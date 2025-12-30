import React, { useState, useEffect, useLayoutEffect, useMemo } from 'react';
import { 
  Heart, Calendar as CalendarIcon, BarChart2, Settings, 
  ChevronLeft, ChevronRight, Plus, X, Save, Download, Upload, 
  Trash2, Moon, Star, Clock, Shield, Zap, Droplet, Sparkles, 
  ListTodo, CheckCircle2, Circle, Loader2, Lightbulb
} from 'lucide-react';

// --- Utility Functions ---

const getDaysInMonth = (year, month) => new Date(year, month + 1, 0).getDate();
const getFirstDayOfMonth = (year, month) => {
  const day = new Date(year, month, 1).getDay();
  return day === 0 ? 6 : day - 1; 
};

const formatDateKey = (date) => {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// --- Gemini API Helper ---
const callGemini = async (prompt) => {
  const apiKey = "AIzaSyDWKeM3s6pVrC7-EPAl0SlaQmY7ULl5zWc"; // Runtime injection
  const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
  
  const fetchWithRetry = async (retries = 3, delayTime = 1000) => {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }]
          })
        }
      );
      
      if (!response.ok) {
        if (response.status === 429 && retries > 0) {
           await delay(delayTime);
           return fetchWithRetry(retries - 1, delayTime * 2);
        }
        throw new Error('API Error');
      }
      
      const data = await response.json();
      return data.candidates?.[0]?.content?.parts?.[0]?.text;
    } catch (error) {
       if (retries > 0) {
         await delay(delayTime);
         return fetchWithRetry(retries - 1, delayTime * 2);
       }
       throw error;
    }
  };

  return fetchWithRetry();
};

// --- Color Themes ---
const THEMES = {
  sky: { primary: 'bg-sky-500', text: 'text-sky-600', ring: 'ring-sky-500', light: 'bg-sky-50', border: 'border-sky-200', active: 'bg-sky-100 text-sky-700' },
  rose: { primary: 'bg-rose-500', text: 'text-rose-600', ring: 'ring-rose-500', light: 'bg-rose-50', border: 'border-rose-200', active: 'bg-rose-100 text-rose-700' },
  violet: { primary: 'bg-violet-500', text: 'text-violet-600', ring: 'ring-violet-500', light: 'bg-violet-50', border: 'border-violet-200', active: 'bg-violet-100 text-violet-700' },
  amber: { primary: 'bg-amber-500', text: 'text-amber-600', ring: 'ring-amber-500', light: 'bg-amber-50', border: 'border-amber-200', active: 'bg-amber-100 text-amber-700' },
  emerald: { primary: 'bg-emerald-500', text: 'text-emerald-600', ring: 'ring-emerald-500', light: 'bg-emerald-50', border: 'border-emerald-200', active: 'bg-emerald-100 text-emerald-700' },
};

// --- Components ---

const Modal = ({ isOpen, onClose, title, children }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-800 w-full max-w-md rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 border-0 dark:border dark:border-slate-700">
        <div className="p-4 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center bg-white dark:bg-slate-800/50">
          <h3 className="text-lg font-bold text-slate-800 dark:text-white">{title}</h3>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">
            <X size={20} className="text-slate-400" />
          </button>
        </div>
        <div className="p-4 max-h-[70vh] overflow-y-auto custom-scrollbar bg-white dark:bg-slate-800">
          {children}
        </div>
      </div>
    </div>
  );
};

export default function App() {
  // --- State Initialization ---
  
  const [entries, setEntries] = useState(() => {
    try { return JSON.parse(localStorage.getItem('loveTracker_entries')) || {}; } catch { return {}; }
  });

  const [wishlist, setWishlist] = useState(() => {
    try { return JSON.parse(localStorage.getItem('loveTracker_wishlist')) || []; } catch { return []; }
  });

  const [cycleSettings, setCycleSettings] = useState(() => {
    try { return JSON.parse(localStorage.getItem('loveTracker_cycleSettings')) || { enabled: false, periodLength: 5, cycleLength: 28 }; } catch { return { enabled: false, periodLength: 5, cycleLength: 28 }; }
  });
  
  const [periodStarts, setPeriodStarts] = useState(() => {
     try { return JSON.parse(localStorage.getItem('loveTracker_periodStarts')) || []; } catch { return []; }
  });

  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [view, setView] = useState('calendar'); 
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  // AI States
  const [aiInsight, setAiInsight] = useState(null);
  const [isGeneratingInsight, setIsGeneratingInsight] = useState(false);
  const [isGeneratingIdea, setIsGeneratingIdea] = useState(false);

  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('loveTracker_theme') || 'sky'; } catch { return 'sky'; }
  });

  const [isDark, setIsDark] = useState(() => {
    try {
      const saved = localStorage.getItem('loveTracker_dark');
      if (saved !== null) return JSON.parse(saved);
      if (typeof window !== 'undefined' && window.matchMedia) {
         return window.matchMedia('(prefers-color-scheme: dark)').matches; 
      }
      return true; 
    } catch { return true; }
  });

  // Form State
  const [formData, setFormData] = useState({
    active: true,
    type: 'Вагінальний',
    count: 1,
    duration: 15,
    rating: 5,
    orgasmMe: false,
    orgasmPartner: false,
    toys: false,
    protection: true,
    reason: '',
    initiator: 'both',
    notes: '',
    tags: ''
  });

  const [wishlistInput, setWishlistInput] = useState({ text: '', category: 'Інше' });

  // --- Effects ---

  useLayoutEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
      document.body.style.backgroundColor = '#0f172a';
    } else {
      document.documentElement.classList.remove('dark');
      document.body.style.backgroundColor = '#f8fafc'; // Force light bg
    }
  }, [isDark]);

  useEffect(() => { localStorage.setItem('loveTracker_entries', JSON.stringify(entries)); }, [entries]);
  useEffect(() => { localStorage.setItem('loveTracker_wishlist', JSON.stringify(wishlist)); }, [wishlist]);
  useEffect(() => { localStorage.setItem('loveTracker_cycleSettings', JSON.stringify(cycleSettings)); }, [cycleSettings]);
  useEffect(() => { localStorage.setItem('loveTracker_periodStarts', JSON.stringify(periodStarts)); }, [periodStarts]);
  useEffect(() => { localStorage.setItem('loveTracker_theme', theme); }, [theme]);
  useEffect(() => { localStorage.setItem('loveTracker_dark', JSON.stringify(isDark)); }, [isDark]);

  // Reset insight when month changes
  useEffect(() => {
    setAiInsight(null);
  }, [currentDate.getMonth()]);

  // --- AI Handlers ---

  const generateInsight = async () => {
    setIsGeneratingInsight(true);
    const statsData = calculateStats();
    // Prepare prompt
    const prompt = `
      Ти — доброзичливий коуч зі стосунків та інтимного здоров'я для додатку "LoveTracker".
      Проаналізуй статистику пари за цей місяць:
      - Кількість активних днів: ${statsData.activeDays}
      - Середня оцінка: ${statsData.avgRating}/5
      - Співвідношення ініціативи: Я ${statsData.initiators.me}, Партнер ${statsData.initiators.partner}, Обоє ${statsData.initiators.both}.
      - Загальний час разом: ${statsData.time}.

      Напиши короткий (максимум 40 слів), теплий та підтримуючий коментар українською мовою. 
      Якщо активність висока — похвали та відзнач гармонію. 
      Якщо низька або є дисбаланс — м'яко запропонуй приділити час одне одному (побачення, розмова).
      Використовуй емодзі. Звертайся до пари ("ви").
    `;

    try {
      const result = await callGemini(prompt);
      setAiInsight(result);
    } catch (e) {
      setAiInsight("Не вдалося отримати пораду від AI. Спробуйте пізніше.");
    } finally {
      setIsGeneratingInsight(false);
    }
  };

  const generateIdea = async () => {
    setIsGeneratingIdea(true);
    const prompt = `
      Придумай одну конкретну, цікаву та романтичну або пристрасну ідею для списку бажань (wishlist) пари.
      Це має бути щось, що можна виконати (дія, місце, експеримент).
      Відповідай ТІЛЬКИ текстом самої ідеї українською мовою. Довжина до 10 слів. Без лапок.
      Приклади: "Спільний масаж при свічках", "Секс у новому місці в квартирі", "Вечір без телефонів з вином".
    `;

    try {
      const result = await callGemini(prompt);
      if (result) {
        setWishlistInput(prev => ({ ...prev, text: result.trim() }));
      }
    } catch (e) {
      alert("AI зараз відпочиває. Спробуйте ще раз!");
    } finally {
      setIsGeneratingIdea(false);
    }
  };

  // --- Helpers for Cycle ---
  
  const getCycleStatus = (date) => {
    if (!cycleSettings.enabled || periodStarts.length === 0) return null;

    const checkDate = new Date(date);
    checkDate.setHours(0, 0, 0, 0);

    const sortedStarts = [...periodStarts].map(d => new Date(d)).sort((a, b) => a - b);
    let lastStart = null;
    for (let start of sortedStarts) {
      if (start <= checkDate) lastStart = start;
      else break;
    }
    
    if (lastStart) {
        const diffTime = Math.abs(checkDate - lastStart);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        if (diffDays < cycleSettings.periodLength) return { type: 'period' };
        const ovulationDay = cycleSettings.cycleLength - 14;
        if (diffDays >= ovulationDay - 2 && diffDays <= ovulationDay + 2) return { type: 'ovulation' };
    }
    return null;
  };

  const togglePeriodStart = (date) => {
      const key = formatDateKey(date);
      if (periodStarts.includes(key)) {
          setPeriodStarts(prev => prev.filter(d => d !== key));
      } else {
          setPeriodStarts(prev => [...prev, key]);
      }
  };

  // --- Handlers ---

  const handleDateClick = (day) => {
    const newDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), day);
    setSelectedDate(newDate);
    const key = formatDateKey(newDate);
    if (entries[key]) setFormData(entries[key]);
    else resetForm();
  };

  const resetForm = () => {
    setFormData({
      active: true, type: 'Вагінальний', count: 1, duration: 15, rating: 5,
      orgasmMe: false, orgasmPartner: false, toys: false, protection: true,
      reason: '', initiator: 'both', notes: '', tags: ''
    });
  };

  const handleSaveEntry = () => {
    const key = formatDateKey(selectedDate);
    setEntries(prev => ({ ...prev, [key]: formData }));
    setIsModalOpen(false);
  };

  const handleDeleteEntry = () => {
    const key = formatDateKey(selectedDate);
    const newEntries = { ...entries };
    delete newEntries[key];
    setEntries(newEntries);
    setIsModalOpen(false);
    resetForm();
  };

  const addWishlistItem = () => {
    if (!wishlistInput.text.trim()) return;
    setWishlist(prev => [...prev, {
        id: Date.now(),
        text: wishlistInput.text,
        category: wishlistInput.category,
        completed: false
    }]);
    setWishlistInput({ ...wishlistInput, text: '' });
  };

  const toggleWishlistItem = (id) => {
      setWishlist(prev => prev.map(item => item.id === id ? { ...item, completed: !item.completed } : item));
  };

  const deleteWishlistItem = (id) => {
      setWishlist(prev => prev.filter(item => item.id !== id));
  };

  const exportData = () => {
    const data = { entries, wishlist, cycleSettings, periodStarts };
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(data));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", "lovetracker_backup.json");
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  const importData = (event) => {
    const fileReader = new FileReader();
    fileReader.readAsText(event.target.files[0], "UTF-8");
    fileReader.onload = e => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (parsed.entries) setEntries(parsed.entries);
        if (parsed.wishlist) setWishlist(parsed.wishlist);
        if (parsed.cycleSettings) setCycleSettings(parsed.cycleSettings);
        if (parsed.periodStarts) setPeriodStarts(parsed.periodStarts);
        alert("Дані успішно імпортовано!");
      } catch (err) { alert("Помилка читання файлу."); }
    };
  };

  // --- Render Helpers ---

  const renderCalendar = () => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const daysInMonth = getDaysInMonth(year, month);
    const firstDay = getFirstDayOfMonth(year, month);
    const days = [];

    for (let i = 0; i < firstDay; i++) days.push(<div key={`empty-${i}`} className="h-10 w-10" />);

    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(year, month, d);
      const dateKey = formatDateKey(dateObj);
      const entry = entries[dateKey];
      const cycleStatus = getCycleStatus(dateObj);
      const isPeriodStart = periodStarts.includes(dateKey);

      const isSelected = selectedDate.getDate() === d && selectedDate.getMonth() === month && selectedDate.getFullYear() === year;
      const isToday = new Date().toDateString() === dateObj.toDateString();

      days.push(
        <button
          key={d}
          onClick={() => handleDateClick(d)}
          className={`
            relative h-11 w-11 flex flex-col items-center justify-center rounded-xl transition-all duration-200
            ${isSelected ? `${THEMES[theme].primary} text-white shadow-lg scale-105 font-bold` : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'}
            ${isToday && !isSelected ? `ring-2 ${THEMES[theme].ring} ring-offset-2 dark:ring-offset-slate-900` : ''}
            ${!isSelected && cycleStatus?.type === 'period' ? 'bg-rose-50 dark:bg-rose-900/20' : ''}
          `}
        >
          <span className={`z-10 text-sm ${!isSelected && cycleStatus?.type === 'period' ? 'text-rose-500 font-medium' : ''}`}>
             {d}
          </span>
          
          <div className="flex gap-0.5 mt-0.5 h-1.5 items-center">
            {entry?.active && <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-sm" />}
            {entry && !entry.active && <div className="w-1.5 h-1.5 rounded-full bg-slate-400 shadow-sm" />}
            {cycleStatus?.type === 'period' && !isSelected && <div className="w-1.5 h-1.5 rounded-full bg-rose-500 shadow-sm" />}
            {cycleStatus?.type === 'ovulation' && !isSelected && <div className="w-1.5 h-1.5 rounded-full bg-violet-400 shadow-sm" />}
          </div>
        </button>
      );
    }
    return days;
  };

  const YearInPixels = () => {
    const year = currentDate.getFullYear();
    const months = Array.from({ length: 12 }, (_, i) => i);

    return (
        <div className="space-y-4">
            <h3 className="font-bold text-slate-700 dark:text-slate-300">Рік у пікселях ({year})</h3>
            <div className="flex flex-col gap-1 overflow-x-auto pb-4">
                {months.map(m => {
                    const days = getDaysInMonth(year, m);
                    return (
                        <div key={m} className="flex gap-1 items-center">
                            <span className="w-8 text-[10px] text-slate-400 uppercase font-bold text-right pr-2">
                                {new Date(year, m, 1).toLocaleString('uk-UA', { month: 'short' })}
                            </span>
                            <div className="flex gap-1">
                                {Array.from({ length: days }, (_, d) => {
                                    const key = formatDateKey(new Date(year, m, d + 1));
                                    const entry = entries[key];
                                    let bgClass = 'bg-slate-100 dark:bg-slate-800'; 
                                    if (entry) {
                                        if (entry.active) {
                                             if (entry.rating >= 5) bgClass = 'bg-emerald-500';
                                             else if (entry.rating >= 3) bgClass = 'bg-emerald-400';
                                             else bgClass = 'bg-emerald-300';
                                        } else {
                                            bgClass = 'bg-rose-400';
                                        }
                                    }
                                    return (
                                        <div key={d} className={`w-3 h-3 rounded-sm ${bgClass}`} title={`${key}`} />
                                    )
                                })}
                            </div>
                        </div>
                    )
                })}
            </div>
             <div className="flex gap-4 text-[10px] text-slate-500 justify-center">
                <span className="flex items-center gap-1"><div className="w-3 h-3 rounded-sm bg-emerald-500"/> Вау (5★)</span>
                <span className="flex items-center gap-1"><div className="w-3 h-3 rounded-sm bg-emerald-300"/> Ок</span>
                <span className="flex items-center gap-1"><div className="w-3 h-3 rounded-sm bg-rose-400"/> Ні</span>
                <span className="flex items-center gap-1"><div className="w-3 h-3 rounded-sm bg-slate-200 dark:bg-slate-800"/> Пусто</span>
            </div>
        </div>
    )
  };

  const calculateStats = () => {
     let activeDays = 0, totalTime = 0, totalRating = 0;
     let initiators = { me: 0, partner: 0, both: 0 };
     let missedDays = 0;
     const currentMonthKey = formatDateKey(currentDate).substring(0, 7);
     
     Object.entries(entries).forEach(([key, data]) => {
        if(key.startsWith(currentMonthKey)) {
            if (data.active) {
                activeDays++; 
                totalTime += (data.duration || 0); 
                totalRating += (data.rating || 0);
                if (data.initiator) initiators[data.initiator]++;
            } else {
                missedDays++;
            }
        }
     });
     
     const totalInitiated = initiators.me + initiators.partner + initiators.both || 1;
     
     return { 
        activeDays, 
        avgRating: activeDays ? (totalRating / activeDays).toFixed(1) : 0,
        time: Math.floor(totalTime / 60) + 'г ' + (totalTime % 60) + 'хв',
        initiators,
        totalInitiated,
        missedDays
     };
  };

  const themeColors = THEMES[theme];
  const stats = calculateStats();

  return (
    <div className={isDark ? 'dark' : ''}>
      <div className={`min-h-screen transition-colors duration-300 ${isDark ? 'bg-slate-900 text-slate-100' : 'bg-slate-50 text-slate-800'} font-sans selection:bg-sky-200 selection:text-sky-900`}>
        {/* Background Decor */}
        <div className={`fixed top-0 left-0 w-full h-64 ${themeColors.primary} opacity-10 blur-3xl -z-10 rounded-b-[50%]`}></div>

        <div className="max-w-md mx-auto min-h-screen flex flex-col relative">
          
          {/* Header */}
          <header className="px-6 pt-12 pb-6 flex justify-between items-center backdrop-blur-sm sticky top-0 z-20">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">LoveTracker</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium tracking-wide uppercase">Приватний щоденник</p>
            </div>
            <button 
              onClick={() => setView(view === 'settings' ? 'calendar' : 'settings')}
              className={`p-3 rounded-2xl transition-all shadow-sm ${view === 'settings' ? `${themeColors.primary} text-white shadow-md` : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:scale-105'}`}
            >
              <Settings size={20} />
            </button>
          </header>

          {/* Main Content Area */}
          <main className="flex-1 px-4 pb-32">
            
            {view === 'calendar' && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                {/* Calendar Card - Updated styles for clean light mode */}
                <div className="bg-white dark:bg-slate-800/60 dark:backdrop-blur-xl rounded-3xl shadow-[0_4px_20px_rgb(0,0,0,0.03)] dark:shadow-xl dark:border dark:border-slate-700 p-5">
                  <div className="flex justify-between items-center mb-6">
                    <button onClick={() => setCurrentDate(new Date(currentDate.setMonth(currentDate.getMonth() - 1)))} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500"><ChevronLeft size={20} /></button>
                    <h2 className="text-lg font-bold capitalize text-slate-800 dark:text-white">
                      {currentDate.toLocaleString('uk-UA', { month: 'long', year: 'numeric' })}
                    </h2>
                    <button onClick={() => setCurrentDate(new Date(currentDate.setMonth(currentDate.getMonth() + 1)))} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500"><ChevronRight size={20} /></button>
                  </div>
                  
                  <div className="grid grid-cols-7 gap-1 mb-2 text-center text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'].map(d => <div key={d}>{d}</div>)}
                  </div>
                  <div className="grid grid-cols-7 gap-y-2 place-items-center">
                    {renderCalendar()}
                  </div>
                </div>

                {/* Selected Day Details */}
                <div className="bg-white dark:bg-slate-800/60 dark:backdrop-blur-xl rounded-3xl shadow-[0_4px_20px_rgb(0,0,0,0.03)] dark:shadow-xl dark:border dark:border-slate-700 p-6 flex flex-col justify-center">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h3 className="text-xl font-bold text-slate-800 dark:text-white">
                        {selectedDate.toLocaleString('uk-UA', { day: 'numeric', month: 'long' })}
                      </h3>
                      <div className="flex items-center gap-2">
                          <p className="text-sm text-slate-500 dark:text-slate-400 capitalize">
                            {selectedDate.toLocaleString('uk-UA', { weekday: 'long' })}
                          </p>
                          {cycleSettings.enabled && getCycleStatus(selectedDate)?.type === 'period' && (
                              <span className="text-[10px] font-bold bg-rose-100 dark:bg-rose-900 text-rose-600 px-2 py-0.5 rounded-full flex items-center gap-1">
                                  <Droplet size={8} fill="currentColor" /> Місячні
                              </span>
                          )}
                          {cycleSettings.enabled && getCycleStatus(selectedDate)?.type === 'ovulation' && (
                              <span className="text-[10px] font-bold bg-violet-100 dark:bg-violet-900 text-violet-600 px-2 py-0.5 rounded-full flex items-center gap-1">
                                  <Sparkles size={8} fill="currentColor" /> Овуляція
                              </span>
                          )}
                      </div>
                    </div>
                    <button onClick={() => setIsModalOpen(true)} className={`text-xs font-bold px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300`}>
                        {entries[formatDateKey(selectedDate)] ? 'Редагувати' : 'Додати'}
                    </button>
                  </div>

                  {entries[formatDateKey(selectedDate)] ? (
                    <div className="space-y-3">
                      {entries[formatDateKey(selectedDate)].active ? (
                        <div className="flex items-center gap-4">
                          <div className={`p-3 rounded-2xl ${themeColors.light} dark:bg-slate-700`}>
                              <Heart className={themeColors.text} size={24} fill="currentColor" />
                          </div>
                          <div>
                              <p className="font-semibold text-slate-800 dark:text-slate-200">
                                {entries[formatDateKey(selectedDate)].type} • {entries[formatDateKey(selectedDate)].count} раз(и)
                              </p>
                              <div className="flex gap-2 text-xs text-slate-500 mt-1">
                                <span className="flex items-center gap-1"><Star size={12} /> {entries[formatDateKey(selectedDate)].rating}/5</span>
                              </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-4">
                          <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-900/20">
                              <Moon className="text-rose-500" size={24} />
                          </div>
                          <div>
                            <p className="font-semibold text-slate-800 dark:text-slate-200">Сексу не було</p>
                            <p className="text-sm text-slate-500">{entries[formatDateKey(selectedDate)].reason || "Без причини"}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-center py-4 text-slate-400 text-sm">
                      Немає записів
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Feature: Year In Pixels (Inside Stats) */}
            {view === 'stats' && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                  <div className="bg-white dark:bg-slate-800/60 dark:backdrop-blur-xl rounded-3xl shadow-[0_4px_20px_rgb(0,0,0,0.03)] dark:shadow-xl dark:border dark:border-slate-700 p-6">
                    <h2 className="text-xl font-bold mb-4 text-slate-800 dark:text-white">Огляд: {currentDate.toLocaleString('uk-UA', { month: 'long' })}</h2>
                    <div className="grid grid-cols-2 gap-4 mb-6">
                      <div className="bg-white dark:bg-slate-700/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-600">
                        <p className="text-2xl font-bold text-emerald-500">{stats.activeDays}</p>
                        <p className="text-xs text-slate-500">Днів сексу</p>
                      </div>
                      <div className="bg-white dark:bg-slate-700/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-600">
                         <p className="text-2xl font-bold text-amber-500">{stats.avgRating}</p>
                         <p className="text-xs text-slate-500">Рейтинг</p>
                      </div>
                    </div>

                    {/* AI Coach Integration */}
                    <div className="mb-6">
                      <div className={`p-4 rounded-2xl transition-all ${aiInsight ? 'bg-gradient-to-br from-indigo-50 to-purple-50 dark:from-indigo-900/30 dark:to-purple-900/30 border border-indigo-100 dark:border-indigo-800' : 'bg-slate-50 dark:bg-slate-700/30'}`}>
                        <div className="flex justify-between items-center mb-2">
                           <h3 className="font-bold text-sm flex items-center gap-2 text-indigo-600 dark:text-indigo-300">
                             <Sparkles size={16} /> AI Love Coach
                           </h3>
                           {!aiInsight && (
                             <button 
                               onClick={generateInsight} 
                               disabled={isGeneratingInsight}
                               className="text-xs bg-white dark:bg-slate-700 px-3 py-1.5 rounded-lg shadow-sm font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50"
                             >
                               {isGeneratingInsight ? <Loader2 size={14} className="animate-spin" /> : 'Отримати аналіз'}
                             </button>
                           )}
                        </div>
                        
                        {isGeneratingInsight && (
                          <div className="py-4 text-center text-xs text-slate-500 animate-pulse">
                            Аналізую ваші дані...
                          </div>
                        )}

                        {aiInsight && (
                          <div className="animate-in fade-in slide-in-from-bottom-2">
                            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                              {aiInsight}
                            </p>
                            <button onClick={() => setAiInsight(null)} className="text-[10px] text-slate-400 mt-2 underline">Оновити</button>
                          </div>
                        )}
                        
                        {!aiInsight && !isGeneratingInsight && (
                           <p className="text-xs text-slate-400 italic">Натисніть, щоб отримати пораду на основі вашої статистики.</p>
                        )}
                      </div>
                    </div>
                    
                    {/* Year In Pixels Component */}
                    <div className="mt-8 pt-8 border-t border-slate-200 dark:border-slate-700">
                        <YearInPixels />
                    </div>
                  </div>
              </div>
            )}

            {/* Feature: Wishlist with AI Generator */}
            {view === 'wishlist' && (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                     <div className="bg-white dark:bg-slate-800/60 dark:backdrop-blur-xl rounded-3xl shadow-[0_4px_20px_rgb(0,0,0,0.03)] dark:shadow-xl dark:border dark:border-slate-700 p-6 min-h-[50vh]">
                         <h2 className="text-xl font-bold mb-4 flex items-center gap-2 text-slate-800 dark:text-white"><Sparkles className="text-amber-400" /> Вішліст</h2>
                         
                         <div className="flex gap-2 mb-2">
                             <input 
                               type="text" 
                               value={wishlistInput.text}
                               onChange={e => setWishlistInput({...wishlistInput, text: e.target.value})}
                               placeholder="Хочу спробувати..."
                               className="flex-1 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-sky-500 text-slate-800 dark:text-white"
                             />
                             <button onClick={addWishlistItem} className={`p-3 rounded-xl ${themeColors.primary} text-white font-bold`}>
                                 <Plus />
                             </button>
                         </div>
                         
                         <div className="flex justify-end mb-6">
                            <button 
                              onClick={generateIdea}
                              disabled={isGeneratingIdea}
                              className="text-xs flex items-center gap-1.5 text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-900/20 px-3 py-1.5 rounded-lg hover:bg-purple-100 dark:hover:bg-purple-900/40 transition-colors disabled:opacity-50"
                            >
                               {isGeneratingIdea ? <Loader2 size={12} className="animate-spin" /> : <Lightbulb size={12} />}
                               Підкажи ідею ✨
                            </button>
                         </div>

                         <div className="space-y-3">
                             {wishlist.length === 0 && <p className="text-center text-slate-400 py-10">Список бажань порожній. Час помріяти!</p>}
                             {wishlist.map(item => (
                                 <div key={item.id} className="flex items-center gap-3 p-3 rounded-xl bg-white dark:bg-slate-700/50 border border-slate-100 dark:border-slate-600 group">
                                     <button onClick={() => toggleWishlistItem(item.id)} className={item.completed ? 'text-emerald-500' : 'text-slate-300'}>
                                         {item.completed ? <CheckCircle2 size={24} /> : <Circle size={24} />}
                                     </button>
                                     <span className={`flex-1 ${item.completed ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'}`}>
                                         {item.text}
                                     </span>
                                     <button onClick={() => deleteWishlistItem(item.id)} className="text-slate-300 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity">
                                         <Trash2 size={18} />
                                     </button>
                                 </div>
                             ))}
                         </div>
                     </div>
                </div>
            )}

            {view === 'settings' && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="bg-white dark:bg-slate-800/60 dark:backdrop-blur-xl rounded-3xl shadow-[0_4px_20px_rgb(0,0,0,0.03)] dark:shadow-xl dark:border dark:border-slate-700 p-6 space-y-8">
                    
                    {/* Cycle Settings */}
                    <section>
                      <h3 className="text-sm uppercase tracking-wider text-slate-500 dark:text-slate-400 font-bold mb-4">Жіночий цикл</h3>
                      <div className="flex items-center justify-between mb-4">
                        <span className="text-slate-700 dark:text-slate-200">Відстежувати цикл</span>
                        <button 
                          onClick={() => setCycleSettings({...cycleSettings, enabled: !cycleSettings.enabled})}
                          className={`w-14 h-8 rounded-full transition-colors flex items-center px-1 ${cycleSettings.enabled ? 'bg-rose-400' : 'bg-slate-200 dark:bg-slate-700'}`}
                        >
                           <div className={`w-6 h-6 rounded-full bg-white shadow-sm transform transition-transform ${cycleSettings.enabled ? 'translate-x-6' : ''}`} />
                        </button>
                      </div>
                      {cycleSettings.enabled && (
                          <div className="grid grid-cols-2 gap-4 animate-in fade-in">
                              <div>
                                  <label className="text-xs text-slate-500 font-bold">Довжина циклу</label>
                                  <input type="number" value={cycleSettings.cycleLength} onChange={e => setCycleSettings({...cycleSettings, cycleLength: parseInt(e.target.value)})} className="w-full mt-1 bg-white dark:bg-slate-700 rounded-lg p-2 border border-slate-200 dark:border-slate-600 text-slate-800 dark:text-white" />
                              </div>
                              <div>
                                  <label className="text-xs text-slate-500 font-bold">Тривалість місячних</label>
                                  <input type="number" value={cycleSettings.periodLength} onChange={e => setCycleSettings({...cycleSettings, periodLength: parseInt(e.target.value)})} className="w-full mt-1 bg-white dark:bg-slate-700 rounded-lg p-2 border border-slate-200 dark:border-slate-600 text-slate-800 dark:text-white" />
                              </div>
                          </div>
                      )}
                    </section>

                    <section>
                      <h3 className="text-sm uppercase tracking-wider text-slate-500 dark:text-slate-400 font-bold mb-4">Зовнішній вигляд</h3>
                      <div className="flex items-center justify-between mb-4">
                        <span className="text-slate-700 dark:text-slate-200">Темний режим</span>
                        <button 
                          onClick={() => setIsDark(!isDark)}
                          className={`w-14 h-8 rounded-full transition-colors flex items-center px-1 ${isDark ? 'bg-slate-700' : 'bg-slate-200'}`}
                        >
                          <div className={`w-6 h-6 rounded-full bg-white shadow-sm transform transition-transform ${isDark ? 'translate-x-6' : ''}`} />
                        </button>
                      </div>
                      <div className="flex justify-center items-center gap-6 py-2">
                        {Object.keys(THEMES).map(c => (
                          <button 
                            key={c} 
                            onClick={() => setTheme(c)}
                            className={`w-5 h-5 rounded-full transition-all ${THEMES[c].primary} ${theme === c ? 'ring-2 ring-offset-2 dark:ring-offset-slate-800 ring-slate-400 scale-125' : 'hover:scale-110'}`}
                          />
                        ))}
                      </div>
                    </section>

                    <section>
                        <h3 className="text-sm uppercase tracking-wider text-slate-500 dark:text-slate-400 font-bold mb-4">Дані</h3>
                        <div className="flex gap-4">
                           <button onClick={exportData} className="flex-1 p-3 rounded-xl bg-slate-50 dark:bg-slate-700 text-sm font-medium flex items-center justify-center gap-2 text-slate-700 dark:text-slate-200"> <Download size={16} /> Експорт</button>
                           <label className="flex-1 p-3 rounded-xl bg-slate-50 dark:bg-slate-700 text-sm font-medium flex items-center justify-center gap-2 cursor-pointer text-slate-700 dark:text-slate-200"> <Upload size={16} /> Імпорт <input type="file" onChange={importData} className="hidden" /></label>
                        </div>
                    </section>
                </div>
              </div>
            )}

          </main>

          {/* Bottom Navigation */}
          <nav className="fixed bottom-0 left-0 w-full bg-white/90 dark:bg-slate-900/90 backdrop-blur-lg border-t border-slate-200 dark:border-slate-800 h-24 z-50 px-6 pb-6 pt-3">
             <div className="max-w-md mx-auto flex justify-between items-center h-full">
                <button onClick={() => setView('calendar')} className={`flex flex-col items-center gap-1 w-16 ${view === 'calendar' ? themeColors.text : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'}`}>
                  <CalendarIcon size={24} />
                  <span className="text-[10px] font-medium">Календар</span>
                </button>
                
                <button onClick={() => setView('wishlist')} className={`flex flex-col items-center gap-1 w-16 ${view === 'wishlist' ? themeColors.text : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'}`}>
                  <ListTodo size={24} />
                  <span className="text-[10px] font-medium">Вішліст</span>
                </button>

                <button onClick={() => setView('stats')} className={`flex flex-col items-center gap-1 w-16 ${view === 'stats' ? themeColors.text : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'}`}>
                  <BarChart2 size={24} />
                  <span className="text-[10px] font-medium">Аналітика</span>
                </button>
            </div>
          </nav>

          {/* Entry Modal */}
          <Modal 
            isOpen={isModalOpen} 
            onClose={() => setIsModalOpen(false)}
            title={`Запис: ${selectedDate.toLocaleString('uk-UA', { day: 'numeric', month: 'long' })}`}
          >
            <div className="space-y-6">
              {/* ... Modal Content ... */}
              {cycleSettings.enabled && (
                  <button 
                    onClick={() => togglePeriodStart(selectedDate)}
                    className={`w-full py-2 px-4 rounded-xl flex items-center justify-between border transition-all ${periodStarts.includes(formatDateKey(selectedDate)) ? 'bg-rose-50 border-rose-200 text-rose-600 dark:bg-rose-900/30 dark:border-rose-800' : 'bg-slate-50 border-slate-200 text-slate-500 dark:bg-slate-800 dark:border-slate-700'}`}
                  >
                      <span className="font-medium text-sm flex items-center gap-2"><Droplet size={16} className={periodStarts.includes(formatDateKey(selectedDate)) ? 'fill-rose-500' : ''} /> Початок місячних</span>
                      {periodStarts.includes(formatDateKey(selectedDate)) && <CheckCircle2 size={16} />}
                  </button>
              )}

              <div className="bg-slate-100 dark:bg-slate-700 p-1 rounded-xl flex text-sm font-medium">
                  <button onClick={() => setFormData({...formData, active: true})} className={`flex-1 py-2 rounded-lg transition-all ${formData.active ? 'bg-white dark:bg-slate-600 shadow-sm text-emerald-600' : 'text-slate-500'}`}>Було ✨</button>
                  <button onClick={() => setFormData({...formData, active: false})} className={`flex-1 py-2 rounded-lg transition-all ${!formData.active ? 'bg-white dark:bg-slate-600 shadow-sm text-rose-500' : 'text-slate-500'}`}>Не було 💤</button>
              </div>

              {formData.active ? (
                <div className="space-y-5 animate-in fade-in slide-in-from-bottom-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Тип акту</label>
                      <div className="grid grid-cols-3 gap-2">
                        {['Вагінальний', 'Оральний', 'Анальний', 'Мастурбація', 'Петтінг', 'Інше'].map(type => (
                            <button key={type} onClick={() => setFormData({...formData, type})} className={`py-2 px-1 text-xs rounded-lg border transition-all ${formData.type === type ? `${themeColors.primary} text-white border-transparent` : 'bg-transparent border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300'}`}>{type}</button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-xs font-bold text-slate-500">Кількість (разів)</label>
                        <input type="number" min="1" max="10" value={formData.count} onChange={(e) => setFormData({...formData, count: parseInt(e.target.value)})} className="w-full bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl px-3 py-3 text-lg font-bold text-center outline-none focus:ring-2 focus:ring-sky-500 text-slate-800 dark:text-white" />
                      </div>
                      <div className="space-y-2">
                        <label className="text-xs font-bold text-slate-500">Тривалість (хв)</label>
                        <input type="number" step="5" value={formData.duration} onChange={(e) => setFormData({...formData, duration: parseInt(e.target.value)})} className="w-full bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl px-3 py-3 text-lg font-bold text-center outline-none focus:ring-2 focus:ring-sky-500 text-slate-800 dark:text-white" />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Рейтинг</label>
                      <div className="flex justify-between bg-slate-50 dark:bg-slate-700/50 p-3 rounded-2xl">
                        {[1, 2, 3, 4, 5].map(r => (
                          <button key={r} onClick={() => setFormData({...formData, rating: r})}>
                            <Star size={32} className={`transition-all ${r <= formData.rating ? 'fill-amber-400 text-amber-400 scale-110' : 'text-slate-300 dark:text-slate-600'}`} />
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <button onClick={() => setFormData({...formData, orgasmMe: !formData.orgasmMe})} className={`p-3 rounded-xl border flex items-center justify-between transition-all ${formData.orgasmMe ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-900/30 dark:border-emerald-800 dark:text-emerald-400' : 'border-slate-200 dark:border-slate-600 text-slate-500'}`}><span className="text-sm font-medium">Мій оргазм</span>{formData.orgasmMe && <Zap size={16} />}</button>
                      <button onClick={() => setFormData({...formData, orgasmPartner: !formData.orgasmPartner})} className={`p-3 rounded-xl border flex items-center justify-between transition-all ${formData.orgasmPartner ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-900/30 dark:border-emerald-800 dark:text-emerald-400' : 'border-slate-200 dark:border-slate-600 text-slate-500'}`}><span className="text-sm font-medium">Партнера</span>{formData.orgasmPartner && <Zap size={16} />}</button>
                      <button onClick={() => setFormData({...formData, protection: !formData.protection})} className={`p-3 rounded-xl border flex items-center justify-between transition-all ${formData.protection ? 'bg-sky-50 border-sky-200 text-sky-700 dark:bg-sky-900/30 dark:border-sky-800 dark:text-sky-400' : 'border-slate-200 dark:border-slate-600 text-slate-500'}`}><span className="text-sm font-medium">Захист</span>{formData.protection && <Shield size={16} />}</button>
                      <button onClick={() => setFormData({...formData, toys: !formData.toys})} className={`p-3 rounded-xl border flex items-center justify-between transition-all ${formData.toys ? 'bg-violet-50 border-violet-200 text-violet-700 dark:bg-violet-900/30 dark:border-violet-800 dark:text-violet-400' : 'border-slate-200 dark:border-slate-600 text-slate-500'}`}><span className="text-sm font-medium">Іграшки</span>{formData.toys && <Zap size={16} />}</button>
                    </div>
                </div>
              ) : (
                  <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2">
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Причина</label>
                    <textarea value={formData.reason} onChange={(e) => setFormData({...formData, reason: e.target.value})} placeholder="Чому ні?" className="w-full bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-2xl p-4 text-base outline-none focus:ring-2 focus:ring-rose-400 min-h-[120px] text-slate-800 dark:text-white" />
                  </div>
              )}

              <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Теги</label>
                  <input type="text" value={formData.tags} onChange={(e) => setFormData({...formData, tags: e.target.value})} placeholder="ранок, спонтанно..." className="w-full bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-slate-400 text-slate-800 dark:text-white" />
              </div>

              <div className="flex gap-3 pt-2">
                  {entries[formatDateKey(selectedDate)] && (
                    <button onClick={handleDeleteEntry} className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-900/20 text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors"><Trash2 size={24} /></button>
                  )}
                  <button onClick={handleSaveEntry} className={`flex-1 p-4 rounded-2xl ${themeColors.primary} text-white font-bold text-lg shadow-xl shadow-${theme}-500/20 active:scale-95 transition-all flex items-center justify-center gap-2`}><Save size={20} /> Зберегти</button>
              </div>
            </div>
          </Modal>

        </div>
      </div>
    </div>
  );
}