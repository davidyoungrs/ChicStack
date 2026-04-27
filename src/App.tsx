import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Cloud, 
  Shirt, 
  History, 
  Maximize2, 
  Plus, 
  Camera as CameraIcon, 
  Sun, 
  Calendar,
  Sparkles,
  ChevronRight,
  LogOut,
  User as UserIcon,
  Trash2,
  RefreshCw,
  Check,
  Mail,
  Apple,
  ShoppingBag,
  ExternalLink,
  Copy,
  X
} from 'lucide-react';
import { useApp } from './context/AppContext';
import { loginWithGoogle, loginWithApple, auth, db } from './lib/firebase';
import { signOut, createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { collection, addDoc, doc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { analyzeClothingImage, suggestOutfits, visualizeOutfit, identifyWornItems, ai } from './lib/gemini';
import { getCurrentWeather } from './lib/weather';
import { CameraModal } from './components/CameraModal';
import { ClothingItem, OutfitSuggestion, WornRecord } from './types';

// Mock weather initially
const INITIAL_WEATHER = { temp: '--', condition: 'Loading...', location: 'Detecting...' };

export default function App() {
  const { user, profile, clothes, history, loading } = useApp();
  const [activeTab, setActiveTab] = useState<'today' | 'wardrobe' | 'scan' | 'history' | 'profile'>('today');
  const [weather, setWeather] = useState<any>(INITIAL_WEATHER);
  const [showWeatherDetails, setShowWeatherDetails] = useState(false);
  const [wardrobeFilter, setWardrobeFilter] = useState('All');
  const [suggestions, setSuggestions] = useState<OutfitSuggestion[]>([]);
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [cameraMode, setCameraMode] = useState<'add' | 'scan' | 'selfie' | 'avatar' | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [avatarInputMode, setAvatarInputMode] = useState<'none' | 'url' | 'file'>('none');
  const [newAvatarUrl, setNewAvatarUrl] = useState('');
  
  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        updateAvatar(reader.result as string);
        setAvatarInputMode('none');
      };
      reader.readAsDataURL(file);
    }
  };

  const updateAvatar = async (url: string) => {
    if (!user) return;
    await updateDoc(doc(db, 'users', user.uid), {
      avatarUrl: url
    });
  };

  const [sellingItem, setSellingItem] = useState<ClothingItem | null>(null);
  const [vintedDescription, setVintedDescription] = useState('');
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false);

  const generateVintedListing = async (item: ClothingItem) => {
    setSellingItem(item);
    setIsGeneratingDescription(true);
    try {
      const prompt = `Generate a catchy Vinted listing title and description for this item: ${item.name}. Category: ${item.category}, Color: ${item.color}, Tags: ${item.tags.join(', ')}. Mention it's from a curated digital wardrobe.`;
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt
      });
      setVintedDescription(response.text || '');
    } catch (err) {
      console.error(err);
      setVintedDescription("Catchy title: " + item.name + "\n\nDescription: Great condition " + item.category + " in " + item.color + ".");
    } finally {
      setIsGeneratingDescription(false);
    }
  };
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [authMode, setAuthMode] = useState<'options' | 'email'>('options');
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    if (activeTab === 'today') {
      navigator.geolocation.getCurrentPosition(async (pos) => {
        const w = await getCurrentWeather(pos.coords.latitude, pos.coords.longitude);
        setWeather(w);
      });
    }
  }, [activeTab]);

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      if (isSignUp) {
        await createUserWithEmailAndPassword(auth, email, password);
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (err: any) {
      setAuthError(err.message || 'Authentication failed');
    }
  };

  const handleSignOut = () => signOut(auth);

  const [scannedItems, setScannedItems] = useState<ClothingItem[]>([]);
  const [isScanning, setIsScanning] = useState(false);

  const onCapture = async (base64: string) => {
    if (!user) return;
    
    if (cameraMode === 'avatar') {
      updateAvatar(`data:image/jpeg;base64,${base64}`);
      setCameraMode(null);
      return;
    }

    setIsProcessing(true);
    const mode = cameraMode;
    setCameraMode(null);

    try {
      if (mode === 'add') {
        const analysis = await analyzeClothingImage(base64);
        const imageUrl = `data:image/jpeg;base64,${base64}`; 
        await addDoc(collection(db, `users/${user.uid}/clothes`), {
          ...analysis,
          userId: user.uid,
          imageUrl,
          createdAt: new Date().toISOString()
        });
      } else if (mode === 'scan') {
        const itemIds = await identifyWornItems(base64, clothes);
        const items = itemIds.map(id => clothes.find(c => c.id === id)).filter(Boolean) as ClothingItem[];
        setScannedItems(items);
        setIsScanning(true);
      } else if (mode === 'selfie') {
        // Just storing the last selfie in state for now, can be linked to history
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  };

  const getSuggestions = async () => {
    setIsSuggesting(true);
    try {
      const res = await suggestOutfits(clothes, weather, history, profile?.stylePreference || 'female');
      // Visualize the first one immediately for wow factor if it has items
      if (res[0]?.items?.length > 0) {
        const visualized = await visualizeOutfit(res[0].items);
        res[0].visualizedUrl = visualized;
      }
      setSuggestions(res);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSuggesting(false);
    }
  };

  const deleteItem = async (id: string) => {
    if (confirm("Remove from wardrobe?")) {
      await deleteDoc(doc(db, `users/${user?.uid}/clothes`, id));
    }
  };

  const markAsWorn = async (items: ClothingItem[]) => {
    if (!user) return;
    const record: Partial<WornRecord> = {
      userId: user.uid,
      date: new Date().toISOString(),
      itemIds: items.map(i => i.id),
      weather: weather as any,
      createdAt: new Date().toISOString()
    };
    await addDoc(collection(db, `users/${user.uid}/history`), record);
    // Update lastWornAt for items
    for (const item of items) {
      await updateDoc(doc(db, `users/${user.uid}/clothes`, item.id), {
        lastWornAt: record.date
      });
    }
    setActiveTab('history');
  };

  if (loading) return (
    <div className="h-screen bg-zinc-950 flex items-center justify-center">
      <motion.div 
        animate={{ scale: [1, 1.2, 1], rotate: [0, 180, 360] }}
        transition={{ duration: 2, repeat: Infinity }}
      >
        <Shirt className="text-zinc-600" size={48} />
      </motion.div>
    </div>
  );

  if (!user) return (
    <div className="h-screen bg-zinc-950 flex flex-col p-8 justify-between text-white font-sans overflow-y-auto no-scrollbar">
      <div className="mt-12">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center rotate-6">
            <Shirt className="text-black" size={28} />
          </div>
          <h1 className="text-4xl font-bold tracking-tight">ChicStack</h1>
        </div>
        <p className="text-zinc-400 text-lg leading-relaxed max-w-xs">
          Your AI-powered digital wardrobe and personal stylist.
        </p>
      </div>

      <div className="space-y-6 flex-1 flex flex-col justify-end pb-12 pt-12">
        {authMode === 'options' ? (
          <div className="space-y-3">
            <button 
              onClick={loginWithGoogle}
              className="w-full bg-white text-black h-16 rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-zinc-200 transition-all active:scale-[0.98]"
            >
              <div className="w-6 h-6 border-2 border-black flex items-center justify-center rounded font-black text-[10px]">G</div>
              Continue with Google
            </button>
            <button 
              onClick={loginWithApple}
              className="w-full bg-zinc-900 border border-zinc-800 text-white h-16 rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-zinc-800 transition-all active:scale-[0.98]"
            >
              <Apple size={20} />
              Continue with Apple
            </button>
            <button 
              onClick={() => setAuthMode('email')}
              className="w-full bg-zinc-900 border border-zinc-800 text-white h-16 rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-zinc-800 transition-all active:scale-[0.98]"
            >
              <Mail size={20} />
              Continue with Email
            </button>
          </div>
        ) : (
          <form onSubmit={handleEmailAuth} className="space-y-4">
             <div className="flex justify-between items-center mb-4">
                <button onClick={() => setAuthMode('options')} className="text-zinc-500 font-bold text-sm">Cancel</button>
                <div className="font-bold">{isSignUp ? 'Create Account' : 'Welcome Back'}</div>
                <div className="w-12" />
             </div>
             
             <div className="space-y-3">
                <input 
                  type="email" 
                  placeholder="Email address"
                  className="w-full bg-zinc-900 border border-zinc-800 h-14 px-5 rounded-2xl focus:outline-none focus:border-zinc-500 transition-all"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                <input 
                  type="password" 
                  placeholder="Password"
                  className="w-full bg-zinc-900 border border-zinc-800 h-14 px-5 rounded-2xl focus:outline-none focus:border-zinc-500 transition-all"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
             </div>

             {authError && <p className="text-red-400 text-xs px-2">{authError}</p>}

             <button 
                type="submit"
                className="w-full bg-white text-black h-16 rounded-2xl font-bold text-lg hover:bg-zinc-200 transition-all"
             >
                {isSignUp ? 'Sign Up' : 'Sign In'}
             </button>

             <button 
               type="button"
               onClick={() => setIsSignUp(!isSignUp)}
               className="w-full text-zinc-500 text-sm font-medium py-2"
             >
               {isSignUp ? 'Already have an account? Sign In' : "Don't have an account? Sign Up"}
             </button>
          </form>
        )}

        <div className="flex justify-around pt-6">
          <div className="flex flex-col items-center">
            <Cloud className="text-zinc-600 mb-2" size={20} />
            <div className="text-[10px] text-zinc-600 font-black tracking-widest uppercase">Weather</div>
          </div>
          <div className="flex flex-col items-center">
            <Sparkles className="text-zinc-600 mb-2" size={20} />
            <div className="text-[10px] text-zinc-600 font-black tracking-widest uppercase">Stylist</div>
          </div>
          <div className="flex flex-col items-center">
            <Maximize2 className="text-zinc-600 mb-2" size={20} />
            <div className="text-[10px] text-zinc-600 font-black tracking-widest uppercase">Mirror</div>
          </div>
        </div>
      </div>
    </div>
  );

  const itemsWornLastWeek = history.filter(h => {
    const date = new Date(h.date);
    const lastWeek = new Date();
    lastWeek.setDate(lastWeek.getDate() - 7);
    return date > lastWeek;
  }).reduce((acc, h) => acc + h.itemIds.length, 0);

  const updateStylePreference = async (pref: 'unisex' | 'male' | 'female') => {
    if (!user) return;
    await updateDoc(doc(db, 'users', user.uid), {
      stylePreference: pref
    });
  };

  const filteredClothes = wardrobeFilter === 'All' 
    ? clothes 
    : clothes.filter(c => c.category === wardrobeFilter);

  const suggestionsNotWornRecently = clothes.filter(c => {
    if (!c.lastWornAt) return true;
    const date = new Date(c.lastWornAt);
    const oneMonthAgo = new Date();
    oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
    return date < oneMonthAgo;
  });

  return (
    <div className="min-h-screen bg-zinc-950 text-white font-sans flex flex-col pb-24">
      {/* Header */}
      <header className="p-6 flex justify-between items-center bg-zinc-950/80 backdrop-blur-md sticky top-0 z-40">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center">
            <Shirt className="text-black" size={18} />
          </div>
          <span className="font-bold text-xl tracking-tight">ChicStack</span>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setActiveTab('profile')}
            className={`w-10 h-10 rounded-full overflow-hidden border-2 transition-all ${activeTab === 'profile' ? 'border-white' : 'border-zinc-800'}`}
          >
            {profile?.avatarUrl ? <img src={profile.avatarUrl} referrerPolicy="no-referrer" /> : <UserIcon size={20} className="m-auto" />}
          </button>
          <button onClick={handleSignOut} className="p-2 text-zinc-500 hover:text-white transition-colors">
            <LogOut size={20} />
          </button>
        </div>
      </header>

      <main className="flex-1 px-6">
        <AnimatePresence mode="wait">
          {activeTab === 'today' && (
            <motion.div 
              key="today"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-8"
            >
              {/* Weather Section */}
              <section 
                className="bg-zinc-900 rounded-3xl p-6 relative overflow-hidden group border border-zinc-800 transition-all duration-500 ease-out"
              >
                <div 
                  className="relative z-10 cursor-pointer"
                  onClick={() => setShowWeatherDetails(!showWeatherDetails)}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="flex items-center gap-2 text-zinc-500 text-xs font-bold uppercase tracking-widest mb-1">
                        <Sun size={14} className="text-amber-500" />
                        {weather.location}
                      </div>
                      <div className="text-5xl font-light mb-1">{weather.temp}°C</div>
                      <div className="text-zinc-400 font-medium">{weather.condition}</div>
                    </div>
                    <div className="p-3 bg-zinc-800 rounded-2xl text-zinc-500 group-hover:text-white transition-colors">
                      <RefreshCw className={showWeatherDetails ? "rotate-180 transition-transform duration-500" : "transition-transform duration-500"} size={20} />
                    </div>
                  </div>
                </div>

                <AnimatePresence>
                  {showWeatherDetails && weather.hourly && (
                    <motion.div 
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="pt-6 mt-6 border-t border-zinc-800">
                        <div className="flex gap-4 overflow-x-auto pb-4 no-scrollbar">
                          {weather.hourly
                            .filter((h: any) => new Date(h.time) > new Date())
                            .slice(0, 24)
                            .map((h: any, i: number) => {
                              const date = new Date(h.time);
                              const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                              const isNextDay = date.getDate() !== new Date().getDate();
                              return (
                                <div key={i} className="flex-shrink-0 text-center space-y-2">
                                  <div className="text-[10px] font-black uppercase text-zinc-600 tracking-tighter flex flex-col items-center">
                                    <span>{time}</span>
                                    {isNextDay && <span className="text-[8px] opacity-70">Tomorrow</span>}
                                  </div>
                                  <div className="w-12 h-16 bg-zinc-800/50 rounded-2xl flex flex-col items-center justify-center border border-zinc-800/50">
                                    <span className="text-sm font-bold">{Math.round(h.temp)}°</span>
                                    <div className="w-1 h-1 bg-zinc-500 rounded-full mt-1" />
                                  </div>
                                  <div className="text-[8px] text-zinc-500 font-medium truncate w-12 px-1">
                                    {h.condition}
                                  </div>
                                </div>
                              );
                            })}
                        </div>
                        <p className="text-[10px] text-zinc-600 mt-2 italic flex items-center gap-1">
                          <Cloud size={10} /> 24-hour forecast from Open-Meteo
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="absolute -bottom-6 -right-6 p-8 opacity-5 transform group-hover:scale-110 group-hover:opacity-10 transition-all pointer-events-none">
                  <Cloud size={160} />
                </div>
              </section>

              {/* Suggestions */}
              <section className="space-y-4">
                <div className="flex justify-between items-end">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight">Daily Picks</h2>
                    <p className="text-zinc-500 text-sm">Based on weather & history</p>
                  </div>
                  <button 
                    onClick={getSuggestions}
                    disabled={isSuggesting}
                    className="p-3 rounded-full bg-white text-black hover:bg-zinc-200 transition-colors disabled:opacity-50"
                  >
                    {isSuggesting ? <RefreshCw className="animate-spin" size={20} /> : <Sparkles size={20} />}
                  </button>
                </div>

                {suggestions.length > 0 ? (
                  <div className="space-y-4">
                    {suggestions.map((s, i) => (
                      <motion.div 
                        key={i}
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.1 }}
                        className="bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden"
                      >
                        {s.visualizedUrl && (
                          <div className="aspect-[4/3] bg-zinc-800 overflow-hidden">
                            <img src={s.visualizedUrl} className="w-full h-full object-cover" />
                          </div>
                        )}
                        <div className="p-6">
                           {s.items && s.items.length > 0 && (
                             <div className="flex -space-x-4 mb-4 overflow-hidden">
                              {s.items.map((item, idx) => (
                                <div key={idx} className="w-16 h-16 rounded-2xl border-4 border-zinc-900 bg-zinc-800 overflow-hidden">
                                  <img src={item.imageUrl} className="w-full h-full object-cover" />
                                </div>
                              ))}
                            </div>
                           )}
                           
                           {s.items && s.items.length === 0 && (
                             <div className="w-12 h-12 bg-amber-500/10 rounded-xl flex items-center justify-center mb-4 text-amber-500">
                               <Sparkles size={24} />
                             </div>
                           )}

                          <p className="text-zinc-400 text-sm mb-6 leading-relaxed">
                            {s.reason}
                          </p>
                          
                          {s.items && s.items.length > 0 ? (
                            <button 
                              onClick={() => markAsWorn(s.items)}
                              className="w-full bg-zinc-800 hover:bg-zinc-700 h-14 rounded-2xl font-bold transition-all flex items-center justify-center gap-2"
                            >
                              Mark as Worn
                            </button>
                          ) : (
                            <button 
                              onClick={() => setActiveTab('wardrobe')}
                              className="w-full bg-amber-500/10 text-amber-500 h-14 rounded-2xl font-bold transition-all flex items-center justify-center gap-2"
                            >
                              Open Closet <ChevronRight size={18} />
                            </button>
                          )}
                        </div>
                      </motion.div>
                    ))}
                  </div>
                ) : (
                  <div className="aspect-square rounded-3xl border-2 border-dashed border-zinc-800 flex flex-col items-center justify-center text-zinc-500 space-y-4">
                    < Shirt size={48} className="opacity-20" />
                    <p className="text-center px-8">Tap the magic wand to get your outfit suggestions</p>
                    <button 
                      onClick={getSuggestions}
                      className="text-white font-bold flex items-center gap-2"
                    >
                      Get Suggestions <ChevronRight size={18} />
                    </button>
                  </div>
                )}
              </section>

              {/* Stats Section */}
              <section className="grid grid-cols-2 gap-4 pb-4">
                <div className="bg-zinc-900/50 p-5 rounded-2xl border border-zinc-800/50">
                  <div className="text-3xl font-bold mb-1">{itemsWornLastWeek}</div>
                  <div className="text-xs text-zinc-500 font-bold uppercase tracking-wider">Items Worn (7d)</div>
                </div>
                <div className="bg-zinc-900/50 p-5 rounded-2xl border border-zinc-800/50">
                  <div className="text-3xl font-bold mb-1">{suggestionsNotWornRecently.length}</div>
                  <div className="text-xs text-zinc-500 font-bold uppercase tracking-wider">Forgotten Gems</div>
                </div>
              </section>
            </motion.div>
          )}

          {activeTab === 'wardrobe' && (
            <motion.div 
              key="wardrobe"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              <div className="flex justify-between items-end">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight">Your Wardrobe</h2>
                  <p className="text-zinc-500 text-sm">{clothes.length} pieces collected</p>
                </div>
                <button 
                  onClick={() => setCameraMode('add')}
                  className="w-12 h-12 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 active:scale-95 transition-all shadow-lg"
                >
                  <Plus size={24} />
                </button>
              </div>

              {/* Category Filter */}
              <div className="flex gap-2 overflow-x-auto no-scrollbar py-2">
                {['All', 'top', 'bottom', 'shoes', 'outerwear', 'accessory'].map(cat => (
                  <button 
                    key={cat} 
                    onClick={() => setWardrobeFilter(cat)}
                    className={`px-4 py-2 rounded-full border transition-all text-xs font-bold uppercase tracking-wider whitespace-nowrap ${wardrobeFilter === cat ? 'bg-white text-black border-white' : 'bg-zinc-900 border-zinc-800 text-zinc-500'}`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-4">
                {filteredClothes.map(item => (
                  <motion.div 
                    layout
                    key={item.id}
                    className="bg-zinc-900 rounded-2xl overflow-hidden border border-zinc-800 group"
                  >
                    <div className="aspect-[4/5] bg-zinc-800 relative">
                      <img src={item.imageUrl} className="w-full h-full object-cover" />
                      <div className="absolute top-2 right-2 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button 
                          onClick={() => generateVintedListing(item)}
                          className="p-2 bg-emerald-500/80 backdrop-blur-md rounded-lg text-white"
                        >
                          <ShoppingBag size={16} />
                        </button>
                        <button 
                          onClick={() => deleteItem(item.id)}
                          className="p-2 bg-black/50 backdrop-blur-md rounded-lg text-red-400"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                    <div className="p-3">
                      <div className="text-sm font-bold truncate">{item.name}</div>
                      <div className="text-[10px] text-zinc-500 uppercase font-black tracking-widest mt-1">{item.category}</div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}

          {activeTab === 'scan' && (
            <motion.div 
              key="scan"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-8 py-10 text-center"
            >
              <div>
                <h2 className="text-3xl font-bold mb-2">Mirror View</h2>
                <p className="text-zinc-500">Scan what you're wearing or take a OOTD selfie</p>
              </div>

              <div className="grid grid-cols-1 gap-6">
                <button 
                  onClick={() => setCameraMode('scan')}
                  className="bg-zinc-900 border border-zinc-800 p-8 rounded-3xl flex flex-col items-center gap-4 hover:border-zinc-500 transition-colors"
                >
                  <div className="w-20 h-20 bg-emerald-500/10 rounded-full flex items-center justify-center shadow-inner">
                    <Maximize2 className="text-emerald-500" size={32} />
                  </div>
                  <div>
                    <div className="text-xl font-bold">Scan Outfit</div>
                    <div className="text-zinc-500 text-sm mt-1">AI identifies what you're wearing</div>
                  </div>
                </button>

                <button 
                  onClick={() => setCameraMode('selfie')}
                  className="bg-zinc-900 border border-zinc-800 p-8 rounded-3xl flex flex-col items-center gap-4 hover:border-zinc-500 transition-colors"
                >
                  <div className="w-20 h-20 bg-blue-500/10 rounded-full flex items-center justify-center shadow-inner">
                    <CameraIcon className="text-blue-500" size={32} />
                  </div>
                  <div>
                    <div className="text-xl font-bold">Today's Selfie</div>
                    <div className="text-zinc-500 text-sm mt-1">Add a photo to your wear history</div>
                  </div>
                </button>
              </div>
            </motion.div>
          )}

          {activeTab === 'history' && (
            <motion.div 
              key="history"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
               <div>
                  <h2 className="text-2xl font-bold tracking-tight">Wear History</h2>
                  <p className="text-zinc-500 text-sm">Your journey through fashion</p>
                </div>

                <div className="space-y-4">
                  {history.map(record => (
                    <div key={record.id} className="bg-zinc-900 rounded-3xl p-5 border border-zinc-800 relative">
                       <div className="flex items-center gap-3 mb-4">
                          <Calendar size={18} className="text-zinc-600" />
                          <div className="font-bold">{new Date(record.date).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</div>
                       </div>
                       
                       <div className="flex gap-2 overflow-x-auto no-scrollbar">
                         {record.itemIds.map(id => {
                           const item = clothes.find(c => c.id === id);
                           if (!item) return null;
                           return (
                             <div key={id} className="w-16 h-20 rounded-xl bg-zinc-800 overflow-hidden flex-shrink-0">
                               <img src={item.imageUrl} className="w-full h-full object-cover" />
                             </div>
                           );
                         })}
                       </div>

                       {record.weather && (
                         <div className="mt-4 pt-4 border-t border-zinc-800 flex justify-between items-center text-xs text-zinc-500">
                           <div className="flex items-center gap-1">
                             <Sun size={12} />
                             {record.weather.temp}°C {record.weather.condition}
                           </div>
                           <div className="font-bold uppercase tracking-widest text-[10px]">VERIFIED WEAR</div>
                         </div>
                       )}
                    </div>
                  ))}

                  {history.length === 0 && (
                    <div className="py-20 text-center text-zinc-500 space-y-4">
                       <History size={48} className="mx-auto opacity-20" />
                       <p>No history yet. Start wearing your outfits!</p>
                    </div>
                  )}
                </div>
            </motion.div>
          )}

          {activeTab === 'profile' && (
            <motion.div 
              key="profile"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-10"
            >
              <div className="text-center py-6">
                <div className="relative inline-block group">
                  <div className="w-28 h-28 rounded-full overflow-hidden border-4 border-zinc-800 mx-auto mb-4 bg-zinc-900 group-hover:border-zinc-500 transition-colors">
                    {profile?.avatarUrl ? <img src={profile.avatarUrl} referrerPolicy="no-referrer" /> : <UserIcon size={48} className="m-auto mt-7 text-zinc-700" />}
                  </div>
                  <button 
                    onClick={() => setAvatarInputMode(avatarInputMode === 'file' ? 'none' : 'file')}
                    className="absolute bottom-4 right-0 w-10 h-10 bg-white text-black rounded-full shadow-xl flex items-center justify-center hover:scale-110 transition-transform"
                  >
                    <CameraIcon size={18} />
                  </button>
                </div>
                <h2 className="text-2xl font-bold">{profile?.name || 'Your Profile'}</h2>
                <p className="text-zinc-500">{profile?.email}</p>

                {avatarInputMode !== 'none' && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="mt-6 p-4 bg-zinc-900 rounded-3xl border border-zinc-800 space-y-4"
                  >
                    <div className="flex gap-2">
                       <button 
                         onClick={() => {
                           setAvatarInputMode('none');
                           setCameraMode('avatar');
                         }}
                         className="flex-1 p-3 bg-zinc-800 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2"
                       >
                         <CameraIcon size={14} /> Take Selfie
                       </button>
                       <label className="flex-1 p-3 bg-zinc-800 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer">
                         <Mail size={14} /> Upload File
                         <input type="file" className="hidden" accept="image/*" onChange={handleAvatarFile} />
                       </label>
                    </div>
                    <div className="flex gap-2">
                      <input 
                        type="url" 
                        placeholder="Or paste an image URL..."
                        className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-zinc-500"
                        value={newAvatarUrl}
                        onChange={(e) => setNewAvatarUrl(e.target.value)}
                      />
                      <button 
                        onClick={() => {
                          if (newAvatarUrl) {
                            updateAvatar(newAvatarUrl);
                            setAvatarInputMode('none');
                            setNewAvatarUrl('');
                          }
                        }}
                        className="p-2 bg-white text-black rounded-xl"
                      >
                        <Check size={18} />
                      </button>
                    </div>
                  </motion.div>
                )}
              </div>

              <section className="space-y-4">
                <h3 className="text-sm font-bold uppercase tracking-widest text-zinc-500">Style Preferences</h3>
                <div className="space-y-3">
                  {[
                    { id: 'female', label: 'Feminine', desc: 'Generally female clothing cuts' },
                    { id: 'male', label: 'Masculine', desc: 'Generally male clothing cuts' },
                    { id: 'unisex', label: 'Unisex', desc: 'Gender-neutral styles and fit' }
                  ].map((pref) => (
                    <button 
                      key={pref.id}
                      onClick={() => updateStylePreference(pref.id as any)}
                      className={`w-full p-4 rounded-2xl border text-left transition-all flex items-center justify-between ${profile?.stylePreference === pref.id ? 'bg-white text-black border-white' : 'bg-zinc-900 border-zinc-800 text-white'}`}
                    >
                      <div>
                        <div className="font-bold">{pref.label}</div>
                        <div className={`text-xs ${profile?.stylePreference === pref.id ? 'text-zinc-600' : 'text-zinc-500'}`}>{pref.desc}</div>
                      </div>
                      {profile?.stylePreference === pref.id && <Check size={20} />}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-zinc-500 px-2 italic">
                  Note: Your AI Stylist will use this preference to recommend outfits that match your choice.
                </p>
              </section>

              <section className="pt-10 border-t border-zinc-900">
                <button 
                  onClick={handleSignOut}
                  className="w-full h-14 rounded-2xl border border-red-500/20 text-red-500 font-bold flex items-center justify-center gap-2"
                >
                  <LogOut size={20} /> Sign Out
                </button>
              </section>
            </motion.div>
          )}

        </AnimatePresence>
      </main>

      {/* Tabs */}
      <nav className="fixed bottom-0 left-0 right-0 p-6 bg-zinc-950/90 backdrop-blur-xl border-t border-zinc-900 z-40">
        <div className="flex justify-around items-center max-w-md mx-auto">
          <button 
            onClick={() => setActiveTab('today')}
            className={`flex flex-col items-center gap-1 transition-colors ${activeTab === 'today' ? 'text-white' : 'text-zinc-600'}`}
          >
            <Cloud size={24} />
            <span className="text-[10px] font-bold uppercase tracking-tighter">Stylist</span>
          </button>
          <button 
            onClick={() => setActiveTab('wardrobe')}
            className={`flex flex-col items-center gap-1 transition-colors ${activeTab === 'wardrobe' ? 'text-white' : 'text-zinc-600'}`}
          >
            <Shirt size={24} />
            <span className="text-[10px] font-bold uppercase tracking-tighter">Closet</span>
          </button>
          <button 
            onClick={() => setActiveTab('scan')}
            className={`flex flex-col items-center gap-1 transition-colors ${activeTab === 'scan' ? 'text-white' : 'text-zinc-600'}`}
          >
            <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center -translate-y-6 shadow-2xl shadow-blue-500/20 border-4 border-zinc-950 text-black">
              <Maximize2 size={24} />
            </div>
          </button>
          <button 
            onClick={() => setActiveTab('history')}
            className={`flex flex-col items-center gap-1 transition-colors ${activeTab === 'history' ? 'text-white' : 'text-zinc-600'}`}
          >
            <History size={24} />
            <span className="text-[10px] font-bold uppercase tracking-tighter">History</span>
          </button>
        </div>
      </nav>

      {/* Modals */}
      {/* Vinted Selling Modal */}
      <AnimatePresence>
        {sellingItem && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] bg-black/90 backdrop-blur-md flex items-center justify-center p-6"
          >
            <div className="bg-zinc-900 w-full max-w-sm rounded-[32px] p-8 border border-zinc-800 space-y-6 overflow-y-auto max-h-[90vh] no-scrollbar">
              <div className="flex justify-between items-center text-zinc-500 mb-2">
                <span className="text-xs font-black uppercase tracking-widest">List on Vinted</span>
                <button onClick={() => setSellingItem(null)} className="p-2 hover:bg-zinc-800 rounded-full transition-colors">
                  <X size={20} />
                </button>
              </div>

              <div className="flex gap-4 items-center">
                <div className="w-20 h-24 rounded-2xl bg-zinc-800 overflow-hidden flex-shrink-0 border border-zinc-800">
                  <img src={sellingItem.imageUrl} className="w-full h-full object-cover" />
                </div>
                <div>
                  <h3 className="font-bold text-lg">{sellingItem.name}</h3>
                  <p className="text-zinc-500 text-xs">Ready to find a new home?</p>
                </div>
              </div>

              <div className="bg-zinc-950 p-5 rounded-2xl border border-zinc-800 space-y-3 shadow-inner">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <Sparkles size={14} className="text-blue-400" />
                    <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">AI Written Listing</span>
                  </div>
                  <button 
                    onClick={() => {
                      navigator.clipboard.writeText(vintedDescription);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-800 hover:bg-white hover:text-black rounded-lg transition-all text-[10px] font-bold uppercase tracking-tight"
                  >
                    <Copy size={12} />
                    Copy
                  </button>
                </div>
                {isGeneratingDescription ? (
                  <div className="h-20 flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="animate-spin text-zinc-700" size={24} />
                    <span className="text-[10px] text-zinc-700 font-bold uppercase tracking-widest">Generating...</span>
                  </div>
                ) : (
                  <p className="text-sm text-zinc-400 leading-relaxed max-h-40 overflow-y-auto whitespace-pre-wrap no-scrollbar">
                    {vintedDescription}
                  </p>
                )}
              </div>

              <div className="p-5 bg-emerald-500/5 rounded-2xl border border-emerald-500/10 space-y-4">
                <div className="flex items-center gap-2 text-emerald-500 font-bold text-sm">
                  <div className="w-6 h-6 rounded-full bg-emerald-500/20 flex items-center justify-center text-xs">!</div>
                  How to sell:
                </div>
                <div className="space-y-3">
                  <div className="flex gap-3">
                    <div className="w-5 h-5 rounded-full bg-zinc-800 flex items-center justify-center text-[10px] font-bold flex-shrink-0">1</div>
                    <p className="text-xs text-zinc-400 leading-tight">Download the photo or take a new one on Vinted.</p>
                  </div>
                  <div className="flex gap-3">
                    <div className="w-5 h-5 rounded-full bg-zinc-800 flex items-center justify-center text-[10px] font-bold flex-shrink-0">2</div>
                    <p className="text-xs text-zinc-400 leading-tight">Click <span className="text-white font-bold underline">Copy</span> above to grab the description.</p>
                  </div>
                  <div className="flex gap-3">
                    <div className="w-5 h-5 rounded-full bg-zinc-800 flex items-center justify-center text-[10px] font-bold flex-shrink-0">3</div>
                    <p className="text-xs text-zinc-400 leading-tight">Open Vinted, click <span className="text-white font-bold">"Sell"</span> and paste it in!</p>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <a 
                  href="https://www.vinted.co.uk/items/new" 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="w-full bg-white text-black h-14 rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-zinc-200 transition-colors"
                >
                  List on Vinted <ExternalLink size={18} />
                </a>
                <button 
                  onClick={() => setSellingItem(null)}
                  className="w-full h-14 rounded-2xl font-bold text-zinc-500 text-sm hover:text-white transition-colors"
                >
                  Maybe later
                </button>
              </div>
              
              <div className="text-[10px] text-zinc-700 text-center uppercase tracking-widest font-black">
                New to Vinted? <a href="https://www.vinted.co.uk/help/1-how-it-works" target="_blank" className="text-zinc-500 underline transition-colors">Setup Guide</a>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <CameraModal 
        isOpen={cameraMode !== null} 
        onClose={() => setCameraMode(null)} 
        onCapture={onCapture}
        title={cameraMode === 'add' ? "Add to Closet" : cameraMode === 'scan' ? "Scan Outfit" : "Today's Selfie"}
      />

      <AnimatePresence>
        {isScanning && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[55] bg-black/90 backdrop-blur-md flex items-center justify-center p-6"
          >
            <div className="bg-zinc-900 w-full max-w-sm rounded-3xl p-8 border border-zinc-800 space-y-6">
              <div className="text-center">
                <div className="w-16 h-16 bg-emerald-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Maximize2 className="text-emerald-500" size={32} />
                </div>
                <h3 className="text-2xl font-bold">Outfit Scanned</h3>
                <p className="text-zinc-500 text-sm">AI identified {scannedItems.length} items from your wardrobe.</p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {scannedItems.map(item => (
                  <div key={item.id} className="aspect-square rounded-xl bg-zinc-800 overflow-hidden border border-zinc-700">
                    <img src={item.imageUrl} className="w-full h-full object-cover" />
                  </div>
                ))}
              </div>

              <div className="space-y-3">
                <button 
                  onClick={() => {
                    markAsWorn(scannedItems);
                    setIsScanning(false);
                  }}
                  className="w-full bg-white text-black h-14 rounded-2xl font-bold flex items-center justify-center gap-2"
                >
                  <Check size={20} /> Save as Worn
                </button>
                <button 
                  onClick={() => setIsScanning(false)}
                  className="w-full bg-zinc-800 text-white h-14 rounded-2xl font-bold"
                >
                  Cancel
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {isProcessing && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center space-y-4">
           <RefreshCw className="text-white animate-spin" size={40} />
           <p className="text-white font-medium animate-pulse">AI is processing wardrobe piece...</p>
        </div>
      )}
    </div>
  );
}
