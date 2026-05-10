import React, { useState, useEffect } from 'react';
import { MapPin, PhoneCall, AlertTriangle, ArrowLeft, Clock, Activity, Crosshair, Navigation, Search, Building, Loader2, Hospital } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';

// Fix for default marker icons in Leaflet + React/Vite
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIconRetina from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

const DefaultIcon = L.icon({
    iconUrl: markerIcon,
    iconRetinaUrl: markerIconRetina,
    shadowUrl: markerShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    shadowSize: [41, 41]
});

const HospitalIcon = L.divIcon({
    html: `<div class="bg-red-600 p-2 rounded-full border-2 border-white shadow-lg"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M3 12h18"/><path d="M12 21V12"/><path d="M9 12V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v8"/></svg></div>`,
    className: '',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16]
});

const UserIcon = L.divIcon({
    html: `<div class="bg-indigo-600 p-2 rounded-full border-2 border-white shadow-lg"><div class="w-2 h-2 rounded-full bg-white animate-ping"></div></div>`,
    className: '',
    iconSize: [24, 24],
    iconAnchor: [12, 12]
});

L.Marker.prototype.options.icon = DefaultIcon;

function MapRecenter({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, 13);
  }, [center, map]);
  return null;
}

function HospitalMarkers({ hospitals, onSelect }: { hospitals: any[], onSelect: (h: any) => void }) {
  return (
    <>
      {hospitals.map((h) => (
        <Marker 
          key={h.id} 
          position={[h.lat, h.lon]} 
          icon={HospitalIcon}
        >
          <Popup>
            <div className="p-1 min-w-[150px]">
               <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1">Emergency Facility</p>
               <p className="text-sm font-bold text-slate-900 mb-2">{h.name}</p>
               <button 
                 onClick={() => onSelect(h)}
                 className="w-full py-1.5 bg-red-600 text-white text-[10px] font-black uppercase tracking-widest rounded-lg hover:bg-red-500 transition-colors"
               >
                 Select for Dispatch
               </button>
            </div>
          </Popup>
        </Marker>
      ))}
    </>
  );
}

export default function AmbulanceTracker({ onBack }: { onBack: () => void }) {
  const [status, setStatus] = useState<'location' | 'hospital-selection' | 'confirmation' | 'calling' | 'dispatched'>('location');
  const [eta, setEta] = useState(8);
  const [locationQuery, setLocationQuery] = useState('');
  const [resolvedLocation, setResolvedLocation] = useState('Current GPS Location');
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [selectedHospital, setSelectedHospital] = useState<any>(null);
  const [isDetecting, setIsDetecting] = useState(false);
  const [distance, setDistance] = useState('0.0');
  const [directionsUrl, setDirectionsUrl] = useState('');

  const fetchNearbyHospitals = async (lat: number, lon: number) => {
    try {
      // Overpass API query for hospitals within 10km
      const overpassQuery = `[out:json];node["amenity"="hospital"](around:10000,${lat},${lon});out;`;
      const res = await fetch(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(overpassQuery)}`);
      const data = await res.json();
      
      const units = data.elements.map((el: any) => ({
        id: el.id,
        name: el.tags.name || "Local Emergency Center",
        lat: el.lat,
        lon: el.lon,
        address: el.tags['addr:full'] || el.tags['addr:street'] || "Near destination area"
      }));
      
      setHospitals(units);
      setStatus('hospital-selection');
    } catch (err) {
      console.error("Overpass search failed:", err);
      alert("Failed to find nearby hospitals. Please try again.");
    }
  };

  const handleDetectLocation = () => {
    setIsDetecting(true);
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const lat = position.coords.latitude;
          const lon = position.coords.longitude;
          setUserLocation([lat, lon]);
          setResolvedLocation(`${lat.toFixed(4)}, ${lon.toFixed(4)}`);
          await fetchNearbyHospitals(lat, lon);
          setIsDetecting(false);
        },
        (error) => {
          setIsDetecting(false);
          alert("Location access denied. Please enter manually.");
        }
      );
    }
  };

  const handleSubmitLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locationQuery.trim()) return;
    setIsDetecting(true);
    
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(locationQuery.trim() + ', India')}`);
      const data = await res.json();
      if (data && data.length > 0) {
        const lat = parseFloat(data[0].lat);
        const lon = parseFloat(data[0].lon);
        setUserLocation([lat, lon]);
        setResolvedLocation(locationQuery.trim());
        await fetchNearbyHospitals(lat, lon);
      } else {
        alert("Location not found.");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsDetecting(false);
    }
  };

  const handleSelectHospital = (h: any) => {
    setSelectedHospital(h);
    if (userLocation) {
        const d = calculateDistance(userLocation[0], userLocation[1], h.lat, h.lon);
        setDistance(d.toFixed(1));
        setEta(Math.ceil(d * 2.5) + 3);
        // Using OpenStreetMap/Leaflet directions or just a simple embedded map view
        setDirectionsUrl(`https://www.openstreetmap.org/export/embed.html?bbox=${Math.min(userLocation[1], h.lon)-0.01},${Math.min(userLocation[0], h.lat)-0.01},${Math.max(userLocation[1], h.lon)+0.01},${Math.max(userLocation[0], h.lat)+0.01}&layer=mapnik&marker=${h.lat},${h.lon}`);
    }
    setStatus('confirmation');
  };

  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371; 
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  useEffect(() => {
    if (status === 'calling') {
      const timer = setTimeout(() => {
        setStatus('dispatched');
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [status]);

  return (
    <div className="space-y-8 max-w-4xl mx-auto py-4">
      <div className="flex items-center gap-4">
        <button onClick={onBack} className="p-3 bg-slate-900 rounded-xl border border-slate-800 text-slate-400 hover:text-slate-100 transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-100">
            Emergency <span className="text-red-500 font-normal">/ Dispatch</span>
          </h1>
          <p className="mono-label !text-red-400">Systematic Tracking Active</p>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {status === 'location' ? (
          <motion.div 
            key="location"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}
            className="max-w-md mx-auto space-y-8 mt-12"
          >
            <div className="text-center space-y-4">
              <div className="w-20 h-20 bg-indigo-500/20 rounded-full flex items-center justify-center mx-auto mb-6">
                <MapPin className="w-10 h-10 text-indigo-500" />
              </div>
              <h2 className="text-3xl font-black uppercase italic tracking-tighter text-slate-100">Set Dispatch <span className="text-indigo-500">Location</span></h2>
              <p className="text-slate-400 font-medium text-sm">We need your location to find nearby hospitals and dispatch an ambulance.</p>
            </div>

            <button 
              onClick={handleDetectLocation}
              disabled={isDetecting}
              className="w-full py-5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-3xl font-black uppercase italic tracking-tighter text-xl transition-all flex items-center justify-center gap-3 disabled:opacity-50 shadow-[0_0_30px_rgba(79,70,229,0.3)]"
            >
              {isDetecting ? (
                <><Loader2 className="w-6 h-6 animate-spin" /> Locating...</>
              ) : (
                <><Navigation className="w-6 h-6" /> Use Current GPS</>
              )}
            </button>

            <div className="flex items-center gap-4 w-full">
              <div className="h-px bg-slate-800 flex-1" />
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">OR ENTER MANUALLY</span>
              <div className="h-px bg-slate-800 flex-1" />
            </div>

            <form onSubmit={handleSubmitLocation} className="space-y-4">
              <div className="relative">
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                <input 
                  type="text" 
                  placeholder="Enter city, address, or zip code" 
                  value={locationQuery}
                  onChange={e => setLocationQuery(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-2xl py-5 pl-14 pr-4 font-black uppercase tracking-widest text-[10px] outline-none focus:border-indigo-500 transition-colors text-slate-100 placeholder:text-slate-700"
                />
              </div>
              <button 
                type="submit"
                disabled={!locationQuery.trim() || isDetecting}
                className="w-full py-4 bg-slate-800 hover:bg-slate-700 text-white rounded-2xl font-black uppercase tracking-widest text-[10px] transition-all disabled:opacity-50"
              >
                Search Units
              </button>
            </form>
          </motion.div>

        ) : status === 'hospital-selection' ? (
          <motion.div 
            key="hospital-selection"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}
            className="space-y-6"
          >
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                 <h2 className="text-3xl font-black uppercase italic tracking-tighter text-slate-100">Select <span className="text-red-500">Hospital</span></h2>
                 <p className="text-slate-400 text-sm font-medium">Showing top emergency units near {resolvedLocation}</p>
              </div>
              <button 
                onClick={() => setStatus('location')}
                className="text-[10px] font-black uppercase tracking-widest text-slate-500 hover:text-white transition-colors flex items-center gap-2"
              >
                <MapPin className="w-3 h-3" /> Change Location
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-[600px]">
               <div className="lg:col-span-2 relative rounded-[2rem] overflow-hidden border border-slate-800 bg-slate-950">
                  <MapContainer 
                    center={userLocation || [20.5937, 78.9629]} 
                    zoom={13} 
                    style={{ width: '100%', height: '100%', background: '#020617' }}
                  >
                    <TileLayer
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    />
                    {userLocation && (
                       <Marker position={userLocation} icon={UserIcon} />
                    )}
                    <HospitalMarkers hospitals={hospitals} onSelect={handleSelectHospital} />
                    <MapRecenter center={userLocation || [20.5937, 78.9629]} />
                  </MapContainer>
                  <div className="absolute top-6 left-6 z-[1000] bg-slate-900 shadow-2xl p-4 rounded-2xl border border-white/5 flex items-center gap-4">
                     <div className="w-3 h-3 rounded-full bg-red-500 animate-pulse" />
                     <p className="text-[10px] font-black uppercase tracking-widest text-white">Live Service Area</p>
                  </div>
               </div>

               <div className="bg-slate-900 border border-slate-800 rounded-[2rem] p-6 overflow-y-auto space-y-4">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Nearby Units</p>
                  {hospitals.length === 0 ? (
                    <div className="py-12 text-center space-y-4">
                       <Loader2 className="w-8 h-8 text-slate-700 animate-spin mx-auto" />
                       <p className="text-sm font-bold text-slate-600">No units found in immediate radius.</p>
                    </div>
                  ) : (
                    hospitals.map((h: any) => (
                      <button 
                        key={h.id}
                        onClick={() => handleSelectHospital(h)}
                        className="w-full text-left p-4 bg-slate-800/50 hover:bg-slate-800 border border-white/5 rounded-2xl transition-all group"
                      >
                         <h3 className="text-sm font-black uppercase tracking-tight text-white group-hover:text-red-400 transition-colors">{h.name}</h3>
                         <p className="text-xs text-slate-400 mt-1 truncate">{h.address}</p>
                         <div className="flex items-center gap-3 mt-3">
                            <span className="text-[10px] font-black uppercase tracking-widest text-indigo-400 bg-indigo-500/10 px-2 py-1 rounded">24/7 Trauma</span>
                            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded">Available</span>
                         </div>
                      </button>
                    ))
                  )}
               </div>
            </div>
          </motion.div>

        ) : status === 'confirmation' ? (
          <motion.div 
            key="confirmation"
            initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.05 }}
            className="max-w-md mx-auto space-y-8 mt-12 bg-slate-900 border border-slate-800 p-8 rounded-[3rem] shadow-2xl relative overflow-hidden"
          >
            <div className="absolute top-0 left-0 w-full h-1 bg-red-500 animate-pulse" />
            <div className="text-center space-y-2">
              <div className="w-20 h-20 bg-emerald-500/20 rounded-full flex items-center justify-center mx-auto mb-6">
                <Building className="w-10 h-10 text-emerald-500" />
              </div>
              <h2 className="text-3xl font-black uppercase italic tracking-tighter text-slate-100 italic">Pre-Dispatch Review</h2>
              <p className="text-slate-400 font-medium">Verify the clinical destination before routing.</p>
            </div>

            <div className="bg-slate-950 rounded-3xl p-6 space-y-6 border border-white/5">
              <div>
                <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest mb-2">Destination Facility</p>
                <div className="flex items-start gap-3">
                   <div className="p-2 bg-red-500/20 rounded-lg shrink-0">
                      <Hospital className="w-5 h-5 text-red-500" />
                   </div>
                   <p className="text-lg font-black uppercase italic tracking-tight text-slate-100">{selectedHospital?.name}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 border-t border-slate-800 pt-6">
                <div>
                  <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest mb-1">Distance</p>
                  <p className="text-2xl font-black italic tracking-tighter text-slate-300">{distance} <span className="text-xs uppercase not-italic font-bold text-slate-600">km</span></p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest mb-1">Dispatch ETA</p>
                  <p className="text-2xl font-black italic tracking-tighter text-emerald-400">{eta} <span className="text-xs uppercase not-italic font-bold text-slate-600">min</span></p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <button 
                onClick={() => setStatus('calling')}
                className="w-full py-5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-black uppercase italic tracking-tighter text-xl transition-all flex items-center justify-center gap-3 shadow-[0_0_30px_rgba(16,185,129,0.3)]"
              >
                <PhoneCall className="w-6 h-6" /> Confirm Dispatch
              </button>
              <button 
                onClick={() => setStatus('hospital-selection')}
                className="w-full py-4 bg-slate-800 hover:bg-slate-700 text-slate-400 rounded-2xl font-black uppercase tracking-widest text-[10px] transition-all"
              >
                Choose Different Hospital
              </button>
            </div>
          </motion.div>

        ) : status === 'calling' ? (
          <motion.div 
            key="calling"
            initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.1 }}
            className="flex flex-col items-center justify-center min-h-[400px] space-y-6"
          >
            <div className="relative">
              <div className="absolute inset-0 bg-red-500 rounded-full animate-ping opacity-20 blur-xl"></div>
              <div className="bg-red-500/20 p-8 rounded-full border border-red-500/30 relative z-10">
                <PhoneCall className="w-16 h-16 text-red-500 animate-pulse" />
              </div>
            </div>
            <h2 className="text-3xl font-black italic uppercase tracking-tighter text-red-500 text-center">
              Dispatching <br/>Ambulance
            </h2>
            <p className="text-slate-400 mono-label animate-pulse text-sm">Routing to {selectedHospital?.name}...</p>
          </motion.div>

        ) : (
          <motion.div 
            key="dispatched"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} 
            className="space-y-6 pb-20"
          >
            <div className="bg-emerald-500/10 border-2 border-emerald-500/30 border-dashed rounded-[2rem] p-8 text-center space-y-2 relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-emerald-500 to-transparent opacity-50"></div>
              <p className="text-emerald-400 font-black uppercase tracking-widest text-xs mb-2 flex items-center justify-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span> Emergency Response Active
              </p>
              <h2 className="text-3xl font-black italic tracking-tighter text-slate-100 uppercase uppercase">Unit #AEX-942</h2>
              <p className="text-slate-300 text-sm md:text-lg font-medium">
                Dispatch confirmed to <span className="text-white font-black italic">{selectedHospital?.name}</span>. 
              </p>
            </div>

            <div className="bg-red-500/10 border border-red-500/20 rounded-[2.5rem] p-8 flex flex-col md:flex-row items-center justify-between gap-8">
              <div className="flex items-center gap-6">
                <div className="bg-red-500 text-white p-5 rounded-full relative shadow-[0_0_50px_rgba(239,68,68,0.5)]">
                  <AlertTriangle className="w-10 h-10" />
                  <div className="absolute top-0 right-0 w-4 h-4 bg-white rounded-full animate-ping"></div>
                </div>
                <div>
                  <h2 className="text-3xl font-black uppercase italic tracking-tighter text-red-500">Unit En Route</h2>
                  <p className="text-red-300 font-bold text-sm">Patient recovery protocol initialized.</p>
                </div>
              </div>
              
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 flex items-center gap-8 min-w-[250px]">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2">Live Arrival ETA</p>
                  <div className="flex flex-col gap-1">
                    <div className="flex items-end gap-1 text-emerald-400">
                      <span className="text-6xl font-black italic leading-none">{eta}</span>
                      <span className="font-black uppercase italic text-sm mb-1">min</span>
                    </div>
                    <span className="text-xs font-black uppercase italic tracking-widest text-slate-500">{distance} km to facility</span>
                  </div>
                </div>
                <Clock className="w-12 h-12 text-slate-800" />
              </div>
            </div>

            <div className="glass-panel p-2 rounded-[3rem] overflow-hidden relative border border-slate-800 shadow-2xl">
              <div className="absolute top-8 left-8 z-[1000] bg-slate-900/80 backdrop-blur-xl border border-white/5 p-4 rounded-2xl flex items-center gap-4">
                <Activity className="w-6 h-6 text-indigo-400" />
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-300">Live Telemetry</p>
                  <p className="text-xs font-black uppercase italic tracking-tighter text-indigo-400">Active Routing Enabled</p>
                </div>
              </div>
              <div className="w-full h-[500px] rounded-[2.5rem] overflow-hidden relative bg-slate-950 border border-slate-800">
                 <MapContainer 
                    center={[selectedHospital?.lat || 20.5937, selectedHospital?.lon || 78.9629]} 
                    zoom={13} 
                    style={{ width: '100%', height: '100%', background: '#020617' }}
                  >
                    <TileLayer
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    />
                    {userLocation && (
                       <Marker position={userLocation} icon={UserIcon} />
                    )}
                    {selectedHospital && (
                       <Marker position={[selectedHospital.lat, selectedHospital.lon]} icon={HospitalIcon} />
                    )}
                    <MapRecenter center={[selectedHospital?.lat || 20.5937, selectedHospital?.lon || 78.9629]} />
                  </MapContainer>
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-[1001]">
                  <div className="relative">
                    <div className="w-48 h-48 border-4 border-indigo-500/20 rounded-full animate-ping"></div>
                    <div className="w-6 h-6 bg-indigo-500 rounded-full absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 shadow-[0_0_30px_rgba(99,102,241,1)]"></div>
                  </div>
                </div>
              </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl flex items-center gap-5">
                <div className="bg-slate-800 p-4 rounded-xl"><Building className="text-indigo-400 w-6 h-6" /></div>
                <div className="overflow-hidden">
                  <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Facility</p>
                  <p className="text-sm text-slate-100 font-black uppercase italic truncate" title={selectedHospital?.name}>{selectedHospital?.name}</p>
                </div>
              </div>
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl flex items-center gap-5">
                <div className="bg-slate-800 p-4 rounded-xl"><Activity className="text-emerald-400 w-6 h-6" /></div>
                <div>
                  <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Clinical Team</p>
                  <p className="text-sm text-slate-100 font-black uppercase italic">Mobile ICU Ready</p>
                </div>
              </div>
              <a href="tel:108" className="bg-slate-900 border border-slate-800 p-6 rounded-3xl flex items-center gap-5 hover:bg-slate-800 transition-all cursor-pointer group">
                <div className="bg-red-500/20 p-4 rounded-xl group-hover:bg-red-500/30 transition-colors"><PhoneCall className="text-red-400 w-6 h-6" /></div>
                <div>
                  <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Emergency</p>
                  <p className="text-sm text-slate-100 font-black uppercase italic">Dial 108 Now</p>
                </div>
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
