import React, { useState, useEffect, useRef } from 'react';
import { 
  BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend 
} from 'recharts';
import { 
  RefreshCw, CheckCircle2, XCircle, AlertCircle, BookmarkCheck, BookOpen, 
  Flame, Award, Target, TrendingUp, Filter, Search, ChevronRight, Brain, 
  Calendar, Check, Sparkles, ExternalLink, ShieldCheck, Atom, FlaskConical, 
  Calculator, Clock, Eye, HelpCircle, Layers, Image as ImageIcon, Maximize2,
  Camera, Upload, Zap, ChevronDown, CheckSquare, BarChart3, AlertTriangle,
  CalendarDays, CheckCircle, ArrowRight, Edit3, Edit2, Save, Code,
  Trash2, Plus, ListTodo, X, Play, Pause, RotateCcw, Timer, Bell,
  ChevronLeft, FileText, FolderOpen, UploadCloud, Bookmark, Settings,
  User, Lock, Key, LogIn, UserPlus, LogOut, Shield, EyeOff, Copy
} from 'lucide-react';

import MathText from './components/MathText';
import { JEE_CHAPTERS } from './data/jeeChapters';

export default function App() {
  const [activeTab, setActiveTab] = useState('scoreboard'); // 'scoreboard' | 'todos' | 'schedule'
  const [stats, setStats] = useState(null);
  const [tests, setTests] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [schedule, setSchedule] = useState([]);
  const [todos, setTodos] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Student Profile & Multi-Tenant PIN Security States
  const [currentStudentId, setCurrentStudentId] = useState(() => {
    return localStorage.getItem('jee_student_id') || 'CON668';
  });
  const [isUnlocked, setIsUnlocked] = useState(() => {
    const sid = localStorage.getItem('jee_student_id') || 'CON668';
    return localStorage.getItem(`jee_unlocked_${sid}`) === 'true';
  });
  const [studentsList, setStudentsList] = useState([]);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [selectedStudentForLogin, setSelectedStudentForLogin] = useState(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [isPinVerifying, setIsPinVerifying] = useState(false);
  const [profileModalTab, setProfileModalTab] = useState('select'); // 'select' | 'create'
  
  // Create friend profile state
  const [newFriendName, setNewFriendName] = useState('');
  const [newFriendInstitute, setNewFriendInstitute] = useState('Concept Suratgarh');
  const [newFriendPin, setNewFriendPin] = useState('');
  const [newFriendConfirmPin, setNewFriendConfirmPin] = useState('');
  const [createFriendError, setCreateFriendError] = useState('');
  const [isCreatingFriend, setIsCreatingFriend] = useState(false);
  const [storageStatus, setStorageStatus] = useState(null);
  const [isManualCloudSyncing, setIsManualCloudSyncing] = useState(false);

  // Admin Vault States (Strictly for Rajan / CON668)
  const [adminVerifiedPin, setAdminVerifiedPin] = useState(() => {
    try {
      return sessionStorage.getItem('jee_admin_pin_session') || '';
    } catch {
      return '';
    }
  });
  const [adminPinInput, setAdminPinInput] = useState('');
  const [adminStudents, setAdminStudents] = useState([]);
  const [adminCloudStatus, setAdminCloudStatus] = useState(null);
  const [adminError, setAdminError] = useState('');
  const [isAdminLoading, setIsAdminLoading] = useState(false);
  const [showAllAdminPins, setShowAllAdminPins] = useState(false);
  const [revealedPinsMap, setRevealedPinsMap] = useState({});
  const [editingStudentPinId, setEditingStudentPinId] = useState(null);
  const [editingStudentNewPin, setEditingStudentNewPin] = useState('');
  const [copiedPinId, setCopiedPinId] = useState(null);

  // Change PIN modal state
  const [showChangePinModal, setShowChangePinModal] = useState(false);
  const [oldPinInput, setOldPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmNewPinInput, setConfirmNewPinInput] = useState('');
  const [changePinError, setChangePinError] = useState('');
  const [changePinSuccess, setChangePinSuccess] = useState('');
  const [isUpdatingPin, setIsUpdatingPin] = useState(false);

  const [profile, setProfile] = useState({
    student_name: 'Rajan Thakral',
    student_id: 'CON668',
    institute: 'Concept Suratgarh',
    class_id: '6458707881',
    is_primary: true
  });
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileNameInput, setProfileNameInput] = useState('');
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  // Helper for all authenticated API requests
  const apiFetch = (url, options = {}) => {
    const isFormData = options.body instanceof FormData;
    const headers = {
      'X-Student-Id': currentStudentId,
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {})
    };
    return fetch(url, { ...options, headers });
  };
  
  // To-Do Tracker States
  const [newTodoText, setNewTodoText] = useState({ Physics: '', Chemistry: '', Mathematics: '' });
  const [newTodoCategory, setNewTodoCategory] = useState({ Physics: 'Practice', Chemistry: 'Practice', Mathematics: 'Practice' });
  const [newTodoPriority, setNewTodoPriority] = useState({ Physics: 'High', Chemistry: 'High', Mathematics: 'High' });
  const [editingTodoId, setEditingTodoId] = useState(null);
  const [editingTodoText, setEditingTodoText] = useState('');
  
  // Selected Test for detailed drilldown
  const [selectedTestId, setSelectedTestId] = useState('dts-05');
  
  // Mistake Vault filters: 'all' | 'wrong' | 'unattempted' | 'correct'
  const [vaultFilter, setVaultFilter] = useState('wrong');
  const [selectedSubject, setSelectedSubject] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Schedule filters
  const [schedulePhase, setSchedulePhase] = useState('All');
  const [scheduleSearch, setScheduleSearch] = useState('');

  // Edit Test Modal state (for 100% accurate subject marks)
  const [editingTest, setEditingTest] = useState(null);
  const [editForm, setEditForm] = useState({ physics: '', chemistry: '', maths: '', total: '' });
  const [isSavingMarks, setIsSavingMarks] = useState(false);

  // Sync state
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatusText, setSyncStatusText] = useState('⚡ SYNC PORTAL');
  const [lastSynced, setLastSynced] = useState('Nov 24, 07:45 AM');
  const [showSyncModal, setShowSyncModal] = useState(false);
  
  // Diagram / Image Lightbox modal
  const [activeDiagram, setActiveDiagram] = useState(null);

  // Resources & Challenges State
  const [resources, setResources] = useState([]);
  const [resourceSubject, setResourceSubject] = useState('Physics'); // 'Physics' | 'Chemistry' | 'Mathematics' | 'All'
  const [resourceCategory, setResourceCategory] = useState('All');
  const [resourceSearch, setResourceSearch] = useState('');
  
  // PDF Reader Modal State
  const [activePdf, setActivePdf] = useState(null);
  const [activePdfPage, setActivePdfPage] = useState(1);
  const [pageInputVal, setPageInputVal] = useState(1);

  // Chapter-wise Question Screenshot Vault State
  const [chapterSnaps, setChapterSnaps] = useState([]);
  const [snapSubject, setSnapSubject] = useState('Physics');
  const [snapChapter, setSnapChapter] = useState(JEE_CHAPTERS.Physics[0].name);
  const [snapChapterSearch, setSnapChapterSearch] = useState('');
  const [snapSearch, setSnapSearch] = useState('');
  const [snapFilterStatus, setSnapFilterStatus] = useState('All'); // 'All' | 'To Revise' | 'Revised' | 'Important' | 'Doubt' | 'Formula' | 'PYQ'
  const [snapDraftTitle, setSnapDraftTitle] = useState('');
  const [snapDraftNote, setSnapDraftNote] = useState('');
  const [snapDraftTag, setSnapDraftTag] = useState('Revision');
  const [isUploadingSnap, setIsUploadingSnap] = useState(false);
  const [snapPasteToast, setSnapPasteToast] = useState('');
  const [isDraggingSnap, setIsDraggingSnap] = useState(false);
  const [previewSnap, setPreviewSnap] = useState(null);
  const [previewEditTitle, setPreviewEditTitle] = useState('');
  const [previewEditNote, setPreviewEditNote] = useState('');
  const [previewEditTag, setPreviewEditTag] = useState('Revision');
  const [isSavingPreview, setIsSavingPreview] = useState(false);
  const snapFileInputRef = useRef(null);

  // Subject-specific Category Presets
  const SUBJECT_CATEGORIES = {
    Physics: [
      'Challenges & PYQs',
      'HCV Selected Questions',
      'Rank Booster',
      'Special Focus',
      'DPP & Practice Sets',
      'Formula & Short Notes'
    ],
    Chemistry: [
      'Physical Chemistry',
      'Organic Chemistry',
      'Inorganic Chemistry',
      'DPP & Practice Sets',
      'NCERT & Revision Notes',
      'Formula & Reaction Sheet',
      'PYQs & Question Bank'
    ],
    Mathematics: [
      'Calculus & Functions',
      'Coordinate Geometry',
      'Algebra & Complex Numbers',
      'Vectors & 3D Geometry',
      'Trigonometry',
      'DPP & Practice Sets',
      'PYQs & Question Bank'
    ]
  };

  // Upload PDF Modal State
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadSubject, setUploadSubject] = useState('Chemistry');
  const [uploadCategory, setUploadCategory] = useState('Physical Chemistry');
  const [uploadCustomCategory, setUploadCustomCategory] = useState('');
  const [isUploadCustomCategory, setIsUploadCustomCategory] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadFile, setUploadFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);

  // Edit Resource & Category Modal State
  const [editingResource, setEditingResource] = useState(null);
  const [editResourceForm, setEditResourceForm] = useState({
    title: '',
    subject: 'Physics',
    category: '',
    customCategory: '',
    isCustomCategory: false
  });

  // Daily Study Hours, Streaks & Analytics State
  const [studyStats, setStudyStats] = useState(null);
  const [showOfflineStudyModal, setShowOfflineStudyModal] = useState(false);
  const [offlineDate, setOfflineDate] = useState('');
  const [offlineHours, setOfflineHours] = useState('2');
  const [offlineMinutes, setOfflineMinutes] = useState('0');
  const [offlineNote, setOfflineNote] = useState('Offline Self-Study / Coaching');
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [goalHoursInput, setGoalHoursInput] = useState('6');

  // Small Animated Calendar State
  const [calendarMonth, setCalendarMonth] = useState(() => new Date());
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });

  // Helper for Local YYYY-MM-DD
  const getLocalDateString = (dateObj) => {
    const d = dateObj || new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const formatTime = (totalSec) => {
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (h > 0) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // RPT & RBT are full pattern 300 marks tests; DTS are 180 marks daily tests
  const isRptOrRbt = (test) => {
    if (!test) return false;
    const str = ((test.id || '') + ' ' + (test.title || '') + ' ' + (test.test || '')).toLowerCase();
    return str.includes('rpt') || str.includes('rbt');
  };

  const getTestMaxMarks = (test) => {
    if (!test) return 180;
    if (test.max_marks && test.max_marks > 0) return test.max_marks;
    return isRptOrRbt(test) ? 300 : 180;
  };

  const [currentDateStr, setCurrentDateStr] = useState(getLocalDateString());

  // JEE Main 2027 Target Date: 22 Jan 2027 09:00 AM IST
  const JEE_TARGET_MS = new Date('2027-01-22T09:00:00+05:30').getTime();
  const [countdown, setCountdown] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });

  useEffect(() => {
    const updateCountdown = () => {
      const diff = JEE_TARGET_MS - Date.now();
      if (diff > 0) {
        setCountdown({
          days: Math.floor(diff / (1000 * 60 * 60 * 24)),
          hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
          minutes: Math.floor((diff / (1000 * 60)) % 60),
          seconds: Math.floor((diff / 1000) % 60),
        });
      } else {
        setCountdown({ days: 0, hours: 0, minutes: 0, seconds: 0 });
      }
    };
    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [JEE_TARGET_MS]);

  // Study Session Timer & Stopwatch State
  const [timerMode, setTimerMode] = useState('stopwatch'); // 'stopwatch' | 'pomodoro'
  const [timerSeconds, setTimerSeconds] = useState(0); // stopwatch elapsed
  const [pomodoroRemaining, setPomodoroRemaining] = useState(25 * 60); // pomodoro remaining
  const [pomodoroDuration, setPomodoroDuration] = useState(25); // 25, 50, 10
  const [isTimerActive, setIsTimerActive] = useState(false);
  const [todayStudySeconds, setTodayStudySeconds] = useState(() => {
    try {
      const saved = localStorage.getItem('jee_study_seconds_' + getLocalDateString());
      return saved ? parseInt(saved, 10) : 0;
    } catch (e) {
      return 0;
    }
  });

  // Sound chime when Pomodoro finishes
  const playChime = () => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
      osc.start();
      osc.stop(ctx.currentTime + 0.8);
    } catch (e) {}
  };

  useEffect(() => {
    let interval = null;
    if (isTimerActive) {
      interval = setInterval(() => {
        const todayKey = 'jee_study_seconds_' + getLocalDateString();
        const updateAndSync = (prev) => {
          const next = prev + 1;
          try { localStorage.setItem(todayKey, next.toString()); } catch (e) {}
          if (next % 15 === 0) {
            apiFetch('/api/study-stats/sync', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ date: getLocalDateString(), seconds: next })
            }).then(() => fetch('/api/study-stats').then(r => r.json()).then(setStudyStats)).catch(() => {});
          }
          return next;
        };

        if (timerMode === 'stopwatch') {
          setTimerSeconds(s => s + 1);
          setTodayStudySeconds(updateAndSync);
        } else {
          setPomodoroRemaining(rem => {
            if (rem <= 1) {
              setIsTimerActive(false);
              playChime();
              alert('🔔 Pomodoro Focus Session Complete! Great work. Take a 5-minute breather.');
              return pomodoroDuration * 60;
            }
            return rem - 1;
          });
          setTodayStudySeconds(updateAndSync);
        }
      }, 1000);
    } else if (todayStudySeconds > 0) {
      // Sync on pause
      apiFetch('/api/study-stats/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: getLocalDateString(), seconds: todayStudySeconds })
      }).then(() => fetch('/api/study-stats').then(r => r.json()).then(setStudyStats)).catch(() => {});
    }
    return () => clearInterval(interval);
  }, [isTimerActive, timerMode, pomodoroDuration]);

  // Midnight Auto-Rollover check (checks every 30s)
  useEffect(() => {
    const interval = setInterval(() => {
      const nowStr = getLocalDateString();
      if (nowStr !== currentDateStr) {
        setCurrentDateStr(nowStr);
        fetchData();
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [currentDateStr, currentStudentId]);

  // File upload input ref
  const fileInputRef = useRef(null);
  const [uploadingForQ, setUploadingForQ] = useState(null);

  const saveFriendProfileToLocalCache = (stuObj) => {
    if (!stuObj || !stuObj.student_id || stuObj.student_id === 'CON668') return;
    try {
      localStorage.setItem('jee_friend_profile', JSON.stringify(stuObj));
      const rawMap = localStorage.getItem('jee_friend_profiles');
      const map = rawMap ? JSON.parse(rawMap) : {};
      map[stuObj.student_id] = stuObj;
      localStorage.setItem('jee_friend_profiles', JSON.stringify(map));
    } catch (e) {
      console.error("Failed to save friend profile cache:", e);
    }
  };

  const ensureFriendProfilesSynced = async (serverList) => {
    let updatedList = Array.isArray(serverList) ? [...serverList] : [];
    const candidates = [];
    try {
      const rawMap = localStorage.getItem('jee_friend_profiles');
      if (rawMap) {
        Object.values(JSON.parse(rawMap)).forEach(p => {
          if (p && p.student_id && p.name && p.pin) candidates.push(p);
        });
      }
      const singleStr = localStorage.getItem('jee_friend_profile');
      if (singleStr) {
        const single = JSON.parse(singleStr);
        if (single && single.student_id && single.name && single.pin && !candidates.some(c => c.student_id === single.student_id)) {
          candidates.push(single);
        }
      }
    } catch (e) {
      console.error("Auto-heal parse error:", e);
    }

    for (const saved of candidates) {
      const exists = updatedList.some(s => s.id === saved.student_id);
      if (!exists) {
        try {
          const res = await fetch('/api/students/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              student_id: saved.student_id,
              name: saved.name,
              institute: saved.institute || 'Concept Suratgarh',
              pin: saved.pin
            })
          });
          if (res.ok) {
            const restored = await res.json();
            updatedList = [...updatedList.filter(s => s.id !== restored.id), restored];
          }
        } catch (e) {
          console.error("Failed to auto-heal friend profile:", saved.student_id, e);
        }
      }
    }
    return updatedList;
  };

  // Fetch students list
  const loadStudentsList = async () => {
    try {
      const [res, storRes] = await Promise.all([
        fetch('/api/students'),
        fetch('/api/storage-status').catch(() => null)
      ]);
      if (storRes && storRes.ok) {
        setStorageStatus(await storRes.json());
      }
      if (res.ok) {
        const list = await res.json();
        const syncedList = await ensureFriendProfilesSynced(list);
        setStudentsList(syncedList);
        return syncedList;
      }
    } catch (err) {
      console.error("Failed to load students list:", err);
    }
    return [];
  };

  const saveStudentTestToLocalBackup = (sid, record) => {
    if (!sid || !record || !record.id) return;
    try {
      const key = `jee_tests_backup_${sid}`;
      const raw = localStorage.getItem(key);
      const map = raw ? JSON.parse(raw) : {};
      map[record.id] = { ...record, _saved_at: Date.now() };
      localStorage.setItem(key, JSON.stringify(map));
    } catch (e) {
      console.error("Failed to backup test marks locally:", e);
    }
  };

  const ensureStudentTestsSynced = async (sid, serverTests, storageInfo) => {
    try {
      const key = `jee_tests_backup_${sid}`;
      const raw = localStorage.getItem(key);
      if (!raw) return false;
      const backupMap = JSON.parse(raw);
      const backedUpList = Object.values(backupMap);
      if (!backedUpList.length) return false;

      const serverMap = {};
      (Array.isArray(serverTests) ? serverTests : []).forEach(t => {
        if (t && t.id) serverMap[t.id] = t;
      });

      const cloudDown = !storageInfo?.cloud_configured || !!storageInfo?.last_sync_error || storageInfo?.last_restore_ok === false;
      const toRestore = backedUpList.filter(b => {
        const srv = serverMap[b.id];
        if (!srv) return true;
        if (cloudDown) {
          return (
            Number(srv.marks_obtained || 0) !== Number(b.marks_obtained || 0) ||
            Number(srv.physics_marks || 0) !== Number(b.physics_marks || 0) ||
            Number(srv.chemistry_marks || 0) !== Number(b.chemistry_marks || 0) ||
            Number(srv.maths_marks || 0) !== Number(b.maths_marks || 0) ||
            String(srv.status || '') !== String(b.status || '')
          );
        }
        return false;
      });

      if (toRestore.length === 0) return false;

      const res = await fetch('/api/ingest', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Student-Id': sid
        },
        body: JSON.stringify({ tests: toRestore, questions: [] })
      });
      return res.ok;
    } catch (e) {
      console.error("Failed to auto-restore tests from local backup:", e);
      return false;
    }
  };

  // Fetch initial data
  const fetchData = async (targetStudentId) => {
    const sid = targetStudentId || currentStudentId;
    const authHeaders = { 'X-Student-Id': sid };
    try {
      setLoading(true);
      // First ensure any local friend profiles are synced/healed on server before loading profile & stats
      const [studentsRawRes, storageRawRes] = await Promise.all([
        fetch('/api/students').then(r => r.json()).catch(() => []),
        fetch('/api/storage-status').then(r => r.json()).catch(() => null)
      ]);
      if (storageRawRes) {
        setStorageStatus(storageRawRes);
      }
      const syncedStudents = await ensureFriendProfilesSynced(studentsRawRes);
      setStudentsList(syncedStudents);

      // Check tests and auto-restore any locally backed-up marks missing due to Render sleep
      const initialTestsRes = await fetch('/api/tests', { headers: authHeaders }).then(r => r.json()).catch(() => []);
      const restoredTests = await ensureStudentTestsSynced(sid, initialTestsRes, storageRawRes);

      const [statsRes, testsRes, questionsRes, scheduleRes, syncRes, todosRes, profileRes, resourcesRes, studyStatsRes, snapsRes] = await Promise.all([
        fetch('/api/stats', { headers: authHeaders }).then(r => r.json()),
        restoredTests ? fetch('/api/tests', { headers: authHeaders }).then(r => r.json()) : Promise.resolve(initialTestsRes),
        fetch('/api/questions', { headers: authHeaders }).then(r => r.json()),
        fetch('/api/schedule', { headers: authHeaders }).then(r => r.json()),
        fetch('/api/sync/status').then(r => r.json()),
        apiFetch('/api/todos', { headers: authHeaders }).then(r => r.json()).catch(() => []),
        apiFetch('/api/profile', { headers: authHeaders }).then(r => r.json()).catch(() => null),
        fetch('/api/resources').then(r => r.json()).catch(() => []),
        fetch('/api/study-stats', { headers: authHeaders }).then(r => r.json()).catch(() => null),
        fetch('/api/chapter-screenshots', { headers: authHeaders }).then(r => r.json()).catch(() => [])
      ]);

      setStats(statsRes);
      setTests(testsRes);
      setQuestions(questionsRes);
      setSchedule(scheduleRes);
      setTodos(Array.isArray(todosRes) ? todosRes : []);
      setResources(Array.isArray(resourcesRes) ? resourcesRes : []);
      setChapterSnaps(Array.isArray(snapsRes) ? snapsRes : []);
      if (studyStatsRes) {
        setStudyStats(studyStatsRes);
        if (studyStatsRes.today_seconds && studyStatsRes.today_seconds > todayStudySeconds) {
          setTodayStudySeconds(studyStatsRes.today_seconds);
        }
      }
      if (profileRes && profileRes.student_name) {
        setProfile(profileRes);
        setProfileNameInput(profileRes.student_name);
      }
      if (syncRes.last_synced) {
        const d = new Date(syncRes.last_synced);
        setLastSynced(d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }));
      }
    } catch (err) {
      console.error("Failed to fetch data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // --- Student Profile & PIN Security Handlers ---
  const loadAdminStudents = async (pinOverride) => {
    if (currentStudentId !== 'CON668') return;
    const pinToUse = (pinOverride !== undefined ? pinOverride : (adminVerifiedPin || adminPinInput)).trim();
    if (!pinToUse) {
      setAdminError('Please enter Rajan\'s Admin PIN');
      return;
    }
    setIsAdminLoading(true);
    setAdminError('');
    try {
      const res = await fetch('/api/admin/students', {
        headers: {
          'X-Student-Id': 'CON668',
          'X-Admin-Pin': pinToUse
        }
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setAdminError(err.detail || 'Admin verification failed');
        if (res.status === 401 || res.status === 403) {
          setAdminVerifiedPin('');
          try { sessionStorage.removeItem('jee_admin_pin_session'); } catch {}
        }
        return;
      }
      const data = await res.json();
      setAdminStudents(Array.isArray(data.students) ? data.students : []);
      if (data.cloud_status) setAdminCloudStatus(data.cloud_status);
      setAdminVerifiedPin(pinToUse);
      setAdminPinInput('');
      try { sessionStorage.setItem('jee_admin_pin_session', pinToUse); } catch {}
    } catch (err) {
      setAdminError('Connection error loading Admin Vault');
    } finally {
      setIsAdminLoading(false);
    }
  };

  const handleAdminResetStudentPin = async (studentId) => {
    const newPin = editingStudentNewPin.trim();
    if (newPin.length < 4) {
      alert('PIN must be at least 4 digits');
      return;
    }
    try {
      const res = await fetch(`/api/admin/students/${studentId}/pin`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Student-Id': 'CON668',
          'X-Admin-Pin': adminVerifiedPin
        },
        body: JSON.stringify({ new_pin: newPin })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.detail || 'Failed to update PIN');
        return;
      }
      setEditingStudentPinId(null);
      setEditingStudentNewPin('');
      await loadAdminStudents(adminVerifiedPin);
    } catch (err) {
      alert('Error updating PIN');
    }
  };

  const handleAdminDeleteStudent = async (studentId, studentName) => {
    if (studentId === 'CON668') return;
    if (!window.confirm(`Delete profile "${studentName}" (${studentId}) and all their test records permanently?`)) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/students/${studentId}`, {
        method: 'DELETE',
        headers: {
          'X-Student-Id': 'CON668',
          'X-Admin-Pin': adminVerifiedPin
        }
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.detail || 'Failed to delete student');
        return;
      }
      await Promise.all([loadAdminStudents(adminVerifiedPin), loadStudentsList()]);
    } catch (err) {
      alert('Error deleting student');
    }
  };

  const handleLockProfile = () => {
    localStorage.removeItem(`jee_unlocked_${currentStudentId}`);
    try { sessionStorage.removeItem('jee_admin_pin_session'); } catch {}
    setAdminVerifiedPin('');
    setAdminStudents([]);
    if (activeTab === 'admin') setActiveTab('scoreboard');
    setIsUnlocked(false);
    loadStudentsList();
    setShowProfileModal(true);
    setPinInput('');
    setPinError('');
  };

  const handleVerifyPin = async (e) => {
    if (e) e.preventDefault();
    const targetStudent = selectedStudentForLogin || studentsList.find(s => s.id === currentStudentId) || { id: 'CON668', name: 'Rajan Thakral' };
    if (!pinInput.trim()) {
      setPinError('Please enter your 4-digit PIN');
      return;
    }

    setIsPinVerifying(true);
    setPinError('');
    try {
      const res = await fetch('/api/students/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: targetStudent.id,
          pin: pinInput.trim()
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setPinError(err.detail || 'Incorrect PIN. Please try again.');
        setIsPinVerifying(false);
        return;
      }

      const data = await res.json();
      const newSid = data.student.id;
      setCurrentStudentId(newSid);
      localStorage.setItem('jee_student_id', newSid);
      localStorage.setItem(`jee_unlocked_${newSid}`, 'true');
      if (newSid !== 'CON668') {
        try { sessionStorage.removeItem('jee_admin_pin_session'); } catch {}
        setAdminVerifiedPin('');
        setAdminStudents([]);
        if (activeTab === 'admin') setActiveTab('scoreboard');
        saveFriendProfileToLocalCache({
          student_id: newSid,
          name: data.student.name,
          institute: data.student.institute,
          pin: pinInput.trim()
        });
      } else {
        const enteredPin = pinInput.trim();
        setAdminVerifiedPin(enteredPin);
        try { sessionStorage.setItem('jee_admin_pin_session', enteredPin); } catch {}
      }
      setIsUnlocked(true);
      setShowProfileModal(false);
      setPinInput('');
      setSelectedStudentForLogin(null);
      await fetchData(newSid);
    } catch (err) {
      setPinError('Connection error while verifying PIN.');
    } finally {
      setIsPinVerifying(false);
    }
  };

  const handleCreateFriendProfile = async (e) => {
    if (e) e.preventDefault();
    const name = newFriendName.trim();
    const pin = newFriendPin.trim();
    const confirmPin = newFriendConfirmPin.trim();

    if (!name) {
      setCreateFriendError('Please enter friend name');
      return;
    }
    if (pin.length < 4) {
      setCreateFriendError('PIN must be at least 4 digits');
      return;
    }
    if (pin !== confirmPin) {
      setCreateFriendError('PINs do not match');
      return;
    }

    setIsCreatingFriend(true);
    setCreateFriendError('');
    try {
      const res = await fetch('/api/students/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name,
          institute: newFriendInstitute.trim() || 'Concept Suratgarh',
          pin: pin
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setCreateFriendError(err.detail || 'Failed to create profile');
        setIsCreatingFriend(false);
        return;
      }

      const newStudent = await res.json();
      setCurrentStudentId(newStudent.id);
      localStorage.setItem('jee_student_id', newStudent.id);
      localStorage.setItem(`jee_unlocked_${newStudent.id}`, 'true');
      saveFriendProfileToLocalCache({
        student_id: newStudent.id,
        name: name,
        institute: newFriendInstitute.trim() || 'Concept Suratgarh',
        pin: pin
      });
      try { sessionStorage.removeItem('jee_admin_pin_session'); } catch {}
      setAdminVerifiedPin('');
      setAdminStudents([]);
      if (activeTab === 'admin') setActiveTab('scoreboard');
      setIsUnlocked(true);
      setShowProfileModal(false);
      setNewFriendName('');
      setNewFriendPin('');
      setNewFriendConfirmPin('');
      await fetchData(newStudent.id);
    } catch (err) {
      setCreateFriendError('Connection error while creating profile');
    } finally {
      setIsCreatingFriend(false);
    }
  };

  const handleUpdatePin = async (e) => {
    if (e) e.preventDefault();
    if (!oldPinInput.trim()) {
      setChangePinError('Please enter your current PIN');
      return;
    }
    if (newPinInput.trim().length < 4) {
      setChangePinError('New PIN must be at least 4 digits');
      return;
    }
    if (newPinInput !== confirmNewPinInput) {
      setChangePinError('New PINs do not match');
      return;
    }

    setIsUpdatingPin(true);
    setChangePinError('');
    setChangePinSuccess('');
    try {
      const res = await fetch('/api/students/pin', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: currentStudentId,
          old_pin: oldPinInput.trim(),
          new_pin: newPinInput.trim()
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setChangePinError(err.detail || 'Failed to update PIN');
        setIsUpdatingPin(false);
        return;
      }

      setChangePinSuccess('PIN updated successfully!');
      if (currentStudentId === 'CON668') {
        const updatedPin = newPinInput.trim();
        setAdminVerifiedPin(updatedPin);
        try { sessionStorage.setItem('jee_admin_pin_session', updatedPin); } catch {}
      } else {
        saveFriendProfileToLocalCache({
          student_id: currentStudentId,
          name: profile.student_name,
          institute: profile.institute,
          pin: newPinInput.trim()
        });
      }
      setTimeout(() => {
        setShowChangePinModal(false);
        setOldPinInput('');
        setNewPinInput('');
        setConfirmNewPinInput('');
        setChangePinSuccess('');
      }, 1200);
    } catch (err) {
      setChangePinError('Connection error while updating PIN');
    } finally {
      setIsUpdatingPin(false);
    }
  };

  // --- To-Do Handlers ---
  const handleToggleTodo = async (id, currentCompleted) => {
    const newCompleted = currentCompleted === 1 ? 0 : 1;
    setTodos(prev => prev.map(t => t.id === id ? { ...t, completed: newCompleted } : t));
    try {
      const res = await apiFetch(`/api/todos/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed: newCompleted })
      });
      if (res.ok) {
        const updated = await res.json();
        setTodos(prev => prev.map(t => t.id === id ? updated : t));
      }
    } catch (err) {
      console.error("Toggle todo error:", err);
    }
  };

  const handleCreateTodo = async (subject) => {
    const text = (newTodoText[subject] || '').trim();
    if (!text) return;
    const category = newTodoCategory[subject] || 'Practice';
    const priority = newTodoPriority[subject] || 'Medium';

    // Normalize subject to exact 'Physics', 'Chemistry', 'Mathematics'
    let normalizedSubject = 'Physics';
    const sLower = (subject || '').toLowerCase();
    if (sLower.includes('chem')) normalizedSubject = 'Chemistry';
    else if (sLower.includes('math')) normalizedSubject = 'Mathematics';
    else normalizedSubject = 'Physics';

    // Optimistic UI item so it appears on screen immediately!
    const tempId = `temp_${Date.now()}`;
    const optimisticTodo = {
      id: tempId,
      subject: normalizedSubject,
      text: text,
      completed: 0,
      priority: priority,
      category: category,
      created_at: new Date().toISOString(),
      completed_at: null
    };

    setTodos(prev => [optimisticTodo, ...prev]);
    setNewTodoText(prev => ({ ...prev, [subject]: '' }));

    try {
      const res = await apiFetch('/api/todos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          subject: normalizedSubject, 
          text: text, 
          category: category, 
          priority: priority 
        })
      });
      if (res.ok) {
        const created = await res.json();
        // Replace temp optimistic item with persisted DB record
        setTodos(prev => prev.map(t => t.id === tempId ? created : t));
      } else {
        const errorMsg = await res.text();
        throw new Error(errorMsg || `Server error (${res.status})`);
      }
    } catch (err) {
      console.error("Create todo error:", err);
      // Rollback optimistic item and restore text so user doesn't lose what they typed
      setTodos(prev => prev.filter(t => t.id !== tempId));
      setNewTodoText(prev => ({ ...prev, [subject]: text }));
      alert("Could not save target: " + (err.message || 'Please check if server is running.'));
    }
  };

  const handleStartEditTodo = (todo) => {
    setEditingTodoId(todo.id);
    setEditingTodoText(todo.text);
  };

  const handleSaveEditTodo = async (id) => {
    const trimmed = editingTodoText.trim();
    if (!trimmed) {
      setEditingTodoId(null);
      return;
    }
    setTodos(prev => prev.map(t => t.id === id ? { ...t, text: trimmed } : t));
    setEditingTodoId(null);
    try {
      const res = await apiFetch(`/api/todos/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed })
      });
      if (res.ok) {
        const updated = await res.json();
        setTodos(prev => prev.map(t => t.id === id ? updated : t));
      }
    } catch (err) {
      console.error("Update todo error:", err);
    }
  };

  const handleDeleteTodo = async (id) => {
    setTodos(prev => prev.filter(t => t.id !== id));
    try {
      await apiFetch(`/api/todos/${id}`, { method: 'DELETE' });
    } catch (err) {
      console.error("Delete todo error:", err);
    }
  };

  // Trigger Sync
  const handleSync = async () => {
    setShowSyncModal(true);
  };

  const handleSaveProfile = async () => {
    const name = profileNameInput.trim();
    if (!name) {
      setEditingProfile(false);
      return;
    }
    setProfile(prev => ({ ...prev, student_name: name }));
    setEditingProfile(false);
    try {
      await apiFetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_name: name })
      });
    } catch (e) {
      console.error(e);
    }
  };

  // Save manual/accurate subject marks edit
  const handleSaveMarks = async () => {
    if (!editingTest) return;
    setIsSavingMarks(true);
    try {
      const p = parseFloat(editForm.physics) || 0;
      const c = parseFloat(editForm.chemistry) || 0;
      const m = parseFloat(editForm.maths) || 0;
      const calculatedSum = p + c + m;
      const total = editForm.total !== '' && editForm.total !== undefined ? (parseFloat(editForm.total) || 0) : calculatedSum;
      const status = editForm.status || (total > 0 ? 'Completed' : 'Absent');

      const maxMarks = getTestMaxMarks(editingTest);
      const totalQuestions = isRptOrRbt(editingTest) ? 75 : 45;

      const recordToSave = {
        ...editingTest,
        id: editingTest.id,
        title: editingTest.title || editingTest.test || editingTest.id,
        date: editingTest.date || '',
        max_marks: maxMarks,
        total_questions: totalQuestions,
        physics_marks: p,
        chemistry_marks: c,
        maths_marks: m,
        marks_obtained: total,
        status: status
      };

      // Optimistically update React state immediately
      setTests(prev => {
        const idx = prev.findIndex(t => t.id === editingTest.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], ...recordToSave };
          return next;
        } else {
          return [recordToSave, ...prev];
        }
      });

      setSchedule(prev => prev.map(s => {
        if (s.id === editingTest.id) {
          return {
            ...s,
            status: status === 'Completed' || total > 0 ? 'completed' : status.toLowerCase(),
            marks_obtained: total
          };
        }
        return s;
      }));

      const res = await apiFetch('/api/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: currentStudentId,
          tests: [recordToSave],
          questions: []
        })
      });

      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(errorText || `Server returned error (${res.status})`);
      }

      saveStudentTestToLocalBackup(currentStudentId, recordToSave);
      const ingestResult = await res.json().catch(() => null);
      if (ingestResult && ingestResult.cloud_error) {
        setStorageStatus(prev => prev ? { ...prev, last_sync_ok: false, last_sync_error: ingestResult.cloud_error } : prev);
      }

      setEditingTest(null);
      await fetchData();
    } catch (err) {
      console.error("Save error:", err);
      alert("⚠️ Error saving marks: " + (err.message || "Could not reach backend. Please verify server is running."));
    } finally {
      setIsSavingMarks(false);
    }
  };

  // Handle Screenshot Upload for a Question
  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !uploadingForQ) return;
    
    const formData = new FormData();
    formData.append('file', file);
    formData.append('question_id', uploadingForQ);

    try {
      const res = await fetch('/api/upload-screenshot', {
        method: 'POST',
        body: formData
      });
      if (res.ok) {
        const data = await res.json();
        setQuestions(prev => prev.map(q => q.id === uploadingForQ ? { ...q, screenshot_url: data.url } : q));
      }
    } catch (err) {
      console.error("Upload error:", err);
    } finally {
      setUploadingForQ(null);
    }
  };

  // --- Chapter-wise Question Screenshot Vault Handlers ---
  const handleUploadChapterSnap = async (file) => {
    if (!file) return;
    const targetChapter = snapChapter === 'ALL'
      ? (JEE_CHAPTERS[snapSubject]?.[0]?.name || 'General')
      : snapChapter;

    const formData = new FormData();
    formData.append('file', file, file.name || `pasted_${Date.now()}.png`);
    formData.append('subject', snapSubject);
    formData.append('chapter', targetChapter);
    formData.append('title', snapDraftTitle.trim());
    formData.append('note', snapDraftNote.trim());
    formData.append('tag', snapDraftTag || 'Revision');

    setIsUploadingSnap(true);
    try {
      const res = await fetch('/api/chapter-screenshots/upload', {
        method: 'POST',
        headers: { 'X-Student-Id': currentStudentId },
        body: formData
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.detail || 'Failed to upload screenshot');
        return;
      }
      const created = await res.json();
      setChapterSnaps(prev => [created, ...prev]);
      setSnapDraftTitle('');
      setSnapDraftNote('');
      setSnapPasteToast(`Saved to ${snapSubject} -> ${targetChapter}`);
      setTimeout(() => setSnapPasteToast(''), 2800);
    } catch (err) {
      console.error('Chapter snap upload error:', err);
      alert('Connection error uploading screenshot');
    } finally {
      setIsUploadingSnap(false);
    }
  };

  const handleUpdateChapterSnap = async (snapId, updates) => {
    try {
      const res = await apiFetch(`/api/chapter-screenshots/${snapId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      if (res.ok) {
        const updated = await res.json();
        setChapterSnaps(prev => prev.map(s => s.id === snapId ? updated : s));
        if (previewSnap && previewSnap.id === snapId) {
          setPreviewSnap(updated);
        }
        return updated;
      }
    } catch (err) {
      console.error('Update snap error:', err);
    }
    return null;
  };

  const handleDeleteChapterSnap = async (snapId) => {
    if (!window.confirm('Remove this screenshot from chapter vault?')) return;
    try {
      const res = await apiFetch(`/api/chapter-screenshots/${snapId}`, { method: 'DELETE' });
      if (res.ok) {
        setChapterSnaps(prev => prev.filter(s => s.id !== snapId));
        if (previewSnap && previewSnap.id === snapId) {
          setPreviewSnap(null);
        }
      }
    } catch (err) {
      console.error('Delete snap error:', err);
    }
  };

  const openSnapPreview = (snap) => {
    setPreviewSnap(snap);
    setPreviewEditTitle(snap.title || '');
    setPreviewEditNote(snap.note || '');
    setPreviewEditTag(snap.tag || 'Revision');
  };

  // Global Ctrl+V Paste listener when Question Snaps tab is active
  useEffect(() => {
    if (activeTab !== 'snaps' || !isUnlocked) return;
    const handlePaste = (e) => {
      if (showProfileModal || showChangePinModal || editingTest || activePdf || previewSnap) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type && items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            handleUploadChapterSnap(file);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [activeTab, isUnlocked, snapSubject, snapChapter, snapDraftTitle, snapDraftNote, snapDraftTag, currentStudentId, showProfileModal, showChangePinModal, editingTest, activePdf, previewSnap]);

  // Keyboard navigation in Screenshot Preview Lightbox
  useEffect(() => {
    if (!previewSnap) return;
    const filteredForNav = chapterSnaps.filter(s => {
      if (s.subject !== snapSubject) return false;
      if (snapChapter !== 'ALL' && s.chapter !== snapChapter) return false;
      if (snapFilterStatus === 'Revised' && !s.revised) return false;
      if (snapFilterStatus === 'To Revise' && s.revised) return false;
      if (['Important', 'Doubt', 'Formula', 'PYQ', 'Revision'].includes(snapFilterStatus) && s.tag !== snapFilterStatus) return false;
      return true;
    });
    const handleKey = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) {
        if (e.key === 'Escape') setPreviewSnap(null);
        return;
      }
      if (e.key === 'Escape') {
        setPreviewSnap(null);
      } else if (e.key === 'ArrowRight' && filteredForNav.length > 1) {
        const idx = filteredForNav.findIndex(x => x.id === previewSnap.id);
        if (idx >= 0) openSnapPreview(filteredForNav[(idx + 1) % filteredForNav.length]);
      } else if (e.key === 'ArrowLeft' && filteredForNav.length > 1) {
        const idx = filteredForNav.findIndex(x => x.id === previewSnap.id);
        if (idx >= 0) openSnapPreview(filteredForNav[(idx - 1 + filteredForNav.length) % filteredForNav.length]);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [previewSnap, chapterSnaps, snapSubject, snapChapter, snapFilterStatus]);

  // --- Resources & PDF Vault Handlers ---
  const handleOpenPdf = (resource) => {
    const page = resource.last_page || 1;
    setActivePdf(resource);
    setActivePdfPage(page);
    setPageInputVal(page);
  };

  const handleUpdatePdfPage = async (resourceId, newPage) => {
    const totalP = activePdf?.total_pages || 9999;
    const p = Math.max(1, Math.min(newPage, totalP));
    setActivePdfPage(p);
    setPageInputVal(p);
    try {
      await fetch(`/api/resources/${resourceId}/progress`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ last_page: p })
      });
      setResources(prev => prev.map(r => r.id === resourceId ? { ...r, last_page: p } : r));
    } catch (err) {
      console.error("Failed to save reading progress:", err);
    }
  };

  const handleUploadResource = async (e) => {
    e.preventDefault();
    if (!uploadFile) {
      alert("Please select a PDF file to upload.");
      return;
    }
    setIsUploading(true);
    const finalCategory = isUploadCustomCategory || uploadCategory === 'Custom'
      ? (uploadCustomCategory.trim() || 'General')
      : uploadCategory;

    const formData = new FormData();
    formData.append('file', uploadFile);
    formData.append('subject', uploadSubject);
    formData.append('category', finalCategory);
    if (uploadTitle.trim()) {
      formData.append('title', uploadTitle.trim());
    }
    try {
      const res = await fetch('/api/resources/upload', {
        method: 'POST',
        body: formData
      });
      if (res.ok) {
        setShowUploadModal(false);
        setUploadFile(null);
        setUploadTitle('');
        setUploadCustomCategory('');
        setIsUploadCustomCategory(false);
        const fresh = await fetch('/api/resources').then(r => r.json());
        setResources(fresh);
      } else {
        const err = await res.json().catch(() => ({}));
        alert(err.detail || 'Upload failed');
      }
    } catch (err) {
      console.error("Resource upload error:", err);
      alert("Error uploading PDF");
    } finally {
      setIsUploading(false);
    }
  };

  const handleStartEditResource = (res) => {
    setEditingResource(res);
    const presets = SUBJECT_CATEGORIES[res.subject] || [];
    const isPreset = presets.includes(res.category);
    setEditResourceForm({
      title: res.title || '',
      subject: res.subject || 'Physics',
      category: isPreset ? res.category : 'Custom',
      customCategory: isPreset ? '' : (res.category || ''),
      isCustomCategory: !isPreset
    });
  };

  const handleSaveResourceEdit = async () => {
    if (!editingResource) return;
    const finalCategory = editResourceForm.isCustomCategory || editResourceForm.category === 'Custom'
      ? (editResourceForm.customCategory.trim() || 'General')
      : editResourceForm.category;

    try {
      const res = await fetch(`/api/resources/${editingResource.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editResourceForm.title.trim() || editingResource.title,
          subject: editResourceForm.subject,
          category: finalCategory
        })
      });
      if (res.ok) {
        const updated = await res.json();
        setResources(prev => prev.map(r => r.id === updated.id ? updated : r));
        if (activePdf?.id === updated.id) setActivePdf(updated);
        setEditingResource(null);
      } else {
        alert("Failed to update resource");
      }
    } catch (err) {
      console.error("Failed to edit resource:", err);
      alert("Error saving category/details");
    }
  };

  const handleDeleteResource = async (resourceId) => {
    if (!window.confirm("Are you sure you want to delete this resource from the vault?")) return;
    try {
      const res = await fetch(`/api/resources/${resourceId}`, { method: 'DELETE' });
      if (res.ok) {
        setResources(prev => prev.filter(r => r.id !== resourceId));
        if (activePdf?.id === resourceId) setActivePdf(null);
      }
    } catch (err) {
      console.error("Delete resource error:", err);
    }
  };

  // --- Offline Study & Goal Handlers ---
  const handleLogOfflineStudy = async (e) => {
    e.preventDefault();
    const totalMinutes = (parseInt(offlineHours || 0, 10) * 60) + parseInt(offlineMinutes || 0, 10);
    if (totalMinutes <= 0) {
      alert("Please enter hours or minutes studied.");
      return;
    }
    try {
      const res = await apiFetch('/api/study-stats/log-offline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: offlineDate || getLocalDateString(),
          minutes: totalMinutes,
          note: offlineNote || 'Offline Self-Study / Coaching'
        })
      });
      if (res.ok) {
        setShowOfflineStudyModal(false);
        setOfflineHours('2');
        setOfflineMinutes('0');
        const fresh = await fetch('/api/study-stats').then(r => r.json());
        setStudyStats(fresh);
        if (fresh.today_seconds) {
          setTodayStudySeconds(fresh.today_seconds);
          try {
            localStorage.setItem('jee_study_seconds_' + getLocalDateString(), fresh.today_seconds.toString());
          } catch (e) {}
        }
      }
    } catch (err) {
      console.error(err);
      alert("Error logging study hours");
    }
  };

  const handleSetStudyGoal = async (e) => {
    e.preventDefault();
    const hours = parseFloat(goalHoursInput);
    if (isNaN(hours) || hours <= 0) return;
    try {
      const res = await apiFetch('/api/study-stats/goal', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goal_hours: hours })
      });
      if (res.ok) {
        setShowGoalModal(false);
        const fresh = await fetch('/api/study-stats').then(r => r.json());
        setStudyStats(fresh);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Selected test metadata
  const currentTest = tests.find(t => t.id === selectedTestId) || tests[0] || {};

  // Filtered questions in Mistake Vault
  const filteredQuestions = questions.filter(q => {
    const matchFilter = vaultFilter === 'all' || q.item_type === vaultFilter;
    const matchSubject = selectedSubject === 'All' || q.subject.toLowerCase() === selectedSubject.toLowerCase();
    const matchTest = !selectedTestId || selectedTestId === 'all' || q.test_id === selectedTestId;
    const matchSearch = !searchQuery || 
      (q.chapter && q.chapter.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (q.question_text && q.question_text.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (q.notes && q.notes.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchFilter && matchSubject && matchTest && matchSearch;
  });

  // Dynamic Schedule calculation based on real date (Automatic Rollover)
  const todayStr = currentDateStr;
  const tomorrowDateObj = new Date();
  tomorrowDateObj.setDate(tomorrowDateObj.getDate() + 1);
  const tomorrowStr = getLocalDateString(tomorrowDateObj);

  const scheduleWithDynamic = schedule.map(s => {
    const isCompleted = s.status === 'completed' || tests.some(t => t.id === s.id && (t.status === 'Completed' || (t.marks_obtained || 0) > 0));
    let dynamicStatus = s.status;
    if (isCompleted) {
      dynamicStatus = 'completed';
    } else if (s.date === todayStr) {
      dynamicStatus = 'today';
    } else if (s.date === tomorrowStr) {
      dynamicStatus = 'tomorrow';
    } else if (s.date < todayStr) {
      dynamicStatus = 'unattempted';
    } else {
      dynamicStatus = 'upcoming';
    }
    return {
      ...s,
      status: dynamicStatus,
      isToday: s.date === todayStr,
      isTomorrow: s.date === tomorrowStr,
      isCompleted
    };
  });

  const todayTest = scheduleWithDynamic.find(s => s.isToday);
  const tomorrowTest = scheduleWithDynamic.find(s => s.isTomorrow);

  // Filtered Schedule items
  const filteredSchedule = scheduleWithDynamic.filter(s => {
    const matchPhase = schedulePhase === 'All' || s.phase.toLowerCase().includes(schedulePhase.toLowerCase());
    const matchSearch = !scheduleSearch || 
      (s.test && s.test.toLowerCase().includes(scheduleSearch.toLowerCase())) ||
      (s.physics && s.physics.toLowerCase().includes(scheduleSearch.toLowerCase())) ||
      (s.chemistry && s.chemistry.toLowerCase().includes(scheduleSearch.toLowerCase())) ||
      (s.maths && s.maths.toLowerCase().includes(scheduleSearch.toLowerCase())) ||
      (s.date && s.date.includes(scheduleSearch));
    return matchPhase && matchSearch;
  });

  // Chart data formatting (only completed tests)
  const chartData = tests
    .filter(t => t.status === 'Completed')
    .reverse()
    .map(t => ({
      name: t.title,
      Total: t.marks_obtained,
      Physics: t.physics_marks,
      Chemistry: t.chemistry_marks,
      Maths: t.maths_marks,
      Accuracy: t.accuracy
    }));

  return (
    <div className="min-h-screen bg-[#070b12] text-slate-100 flex flex-col selection:bg-cyan-500 selection:text-black">
      
      {/* Background glow effects */}
      <div className="fixed top-0 left-1/4 w-96 h-96 bg-cyan-500/10 rounded-full blur-[130px] pointer-events-none" />
      <div className="fixed top-1/3 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-[130px] pointer-events-none" />

      {/* Hidden file input for screenshot uploads */}
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleFileUpload} 
        accept="image/*" 
        className="hidden" 
      />

      {/* TOP HEADER */}
      <header className="sticky top-0 z-40 backdrop-blur-md bg-[#0a0f1d]/90 border-b border-slate-800/80 px-6 py-3.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          
          {/* Logo & Student Info */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 via-indigo-500 to-purple-600 p-[1px] shadow-lg shadow-cyan-500/20">
              <div className="w-full h-full bg-[#090d16] rounded-[11px] flex items-center justify-center">
                <Brain className="w-5 h-5 text-cyan-400" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent">
                  JEE Test Analyzer
                </h1>
                <span className="px-2 py-0.5 text-[10px] font-semibold bg-cyan-950/80 text-cyan-300 border border-cyan-800/60 rounded-full uppercase tracking-wider">
                  Localhost
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="text-slate-200 font-medium">{profile.institute || 'Concept Suratgarh'}</span>
                <span className="text-slate-600">•</span>
                <span className="text-cyan-400 font-mono font-semibold">{profile.student_id || 'CON668'}</span>
                <span className="text-slate-600">•</span>
                {editingProfile ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      autoFocus
                      type="text"
                      value={profileNameInput}
                      onChange={(e) => setProfileNameInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveProfile();
                        if (e.key === 'Escape') setEditingProfile(false);
                      }}
                      className="bg-slate-950 border border-cyan-500 rounded px-1.5 py-0.5 text-xs text-white outline-none w-28"
                    />
                    <button onClick={handleSaveProfile} className="text-emerald-400 hover:text-emerald-300 text-[10px] font-bold cursor-pointer">Save</button>
                    <button onClick={() => setEditingProfile(false)} className="text-slate-500 hover:text-slate-300 text-[10px] cursor-pointer">✕</button>
                  </div>
                ) : (
                  <button 
                    onClick={() => {
                      setProfileNameInput(profile.student_name);
                      setEditingProfile(true);
                    }}
                    className="flex items-center gap-1 hover:text-cyan-300 cursor-pointer transition-colors"
                    title="Click to change student name"
                  >
                    <span className="text-slate-200 font-medium">{profile.student_name || 'Student'}</span>
                    <Edit2 className="w-3 h-3 text-slate-500 hover:text-cyan-400" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Student Profile Pill & Security Controls */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2.5 bg-slate-900/90 border border-slate-700/80 hover:border-cyan-500/50 rounded-xl px-3 py-1.5 transition-all shadow-sm">
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs ${
                profile.is_primary ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
              }`}>
                {profile.student_name ? profile.student_name.charAt(0).toUpperCase() : 'S'}
              </div>
              <div className="flex flex-col text-left">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-100 max-w-[130px] truncate">
                    {profile.student_name || 'Rajan Thakral'}
                  </span>
                  {profile.is_primary ? (
                    <span className="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1 py-0.2 rounded font-mono font-semibold">ADMIN</span>
                  ) : (
                    <span className="text-[9px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1 py-0.2 rounded font-mono font-semibold">STUDENT</span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono">
                  <span>{currentStudentId}</span>
                  <span className="text-slate-600">•</span>
                  <span className="text-emerald-400 flex items-center gap-0.5">
                    <ShieldCheck className="w-2.5 h-2.5" /> PIN Protected
                  </span>
                </div>
              </div>

              <div className="h-4 w-[1px] bg-slate-700 mx-0.5" />

              {/* Quick Switch Profile Button */}
              <button
                onClick={() => {
                  loadStudentsList();
                  setShowProfileModal(true);
                }}
                className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-cyan-400 text-xs flex items-center gap-1 cursor-pointer transition-colors"
                title="Switch Profile / Add Friend"
              >
                <User className="w-3.5 h-3.5" />
                <span className="hidden md:inline text-[11px] font-medium">Switch</span>
              </button>

              {/* Quick Lock Button */}
              <button
                onClick={handleLockProfile}
                className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-rose-400 text-xs flex items-center gap-1 cursor-pointer transition-colors"
                title="Lock Dashboard with PIN"
              >
                <Lock className="w-3.5 h-3.5" />
                <span className="hidden md:inline text-[11px] font-medium">Lock</span>
              </button>

              {/* Change PIN Button */}
              <button
                onClick={() => setShowChangePinModal(true)}
                className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-amber-400 text-xs flex items-center cursor-pointer transition-colors"
                title="Change Security PIN"
              >
                <Key className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* SYNC / EXTRACT BUTTON */}
            <button
              onClick={handleSync}
              className="relative group px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-all duration-300 shadow-md bg-gradient-to-r from-cyan-500/20 via-indigo-500/20 to-purple-500/20 hover:from-cyan-500/30 hover:via-indigo-500/30 hover:to-purple-500/30 text-white border border-cyan-500/50 hover:border-cyan-400 shadow-cyan-500/10 hover:shadow-cyan-500/25 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 text-cyan-400 group-hover:rotate-180 transition-transform duration-500" />
              <span className="tracking-wide">⚡ SYNC PORTAL DATA</span>
            </button>
          </div>
        </div>
      </header>

      {/* Cloud Backup Warning Banner (shown if Render Cloudinary credentials are missing/invalid or restore failed) */}
      {storageStatus && (!storageStatus.cloud_configured || storageStatus.last_sync_error || (storageStatus.last_restore_ok === false && storageStatus.last_restore_error && storageStatus.last_restore_error !== 'No cloud backup found yet')) && (
        <div className="max-w-7xl mx-auto w-full px-6 pt-3">
          <div className="px-4 py-2 rounded-xl bg-amber-950/40 border border-amber-500/40 text-amber-200 text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                <strong>Cloud Backup Issue:</strong>{' '}
                {storageStatus.last_sync_error
                  ? storageStatus.last_sync_error
                  : (storageStatus.last_restore_error && storageStatus.last_restore_error !== 'No cloud backup found yet')
                    ? `Restore failed (${storageStatus.last_restore_error})`
                    : 'Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY & CLOUDINARY_API_SECRET in Render Environment.'}
              </span>
            </div>
            <span className="text-[10px] text-emerald-300 font-medium bg-emerald-950/50 border border-emerald-500/30 px-2 py-0.5 rounded-full">
              Device Auto-Backup Active
            </span>
          </div>
        </div>
      )}

      {/* NAVIGATION TABS */}
      <div className="max-w-7xl mx-auto w-full px-6 pt-5">
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
          <div className="flex flex-wrap gap-2">
            
            {/* Tab 1: Scoreboard & Test Breakdown */}
            <button
              onClick={() => setActiveTab('scoreboard')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                activeTab === 'scoreboard'
                  ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/40 shadow-sm shadow-cyan-500/20'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <TrendingUp className="w-4 h-4 text-cyan-400" />
              <span>Scoreboard & Test History</span>
            </button>

            {/* Tab 2: Study To-Do Tracker */}
            <button
              onClick={() => setActiveTab('todos')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                activeTab === 'todos'
                  ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/40 shadow-sm shadow-cyan-500/20'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <ListTodo className="w-4 h-4 text-cyan-400" />
              <span>Subject To-Do Tracker</span>
              <span className="px-1.5 py-0.2 text-[9px] bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 rounded-full font-mono">
                {todos.filter(t => !t.completed).length} Pending
              </span>
            </button>

            {/* Tab 3: Test Schedule & Syllabus */}
            <button
              onClick={() => setActiveTab('schedule')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer relative ${
                activeTab === 'schedule'
                  ? 'bg-amber-500/15 text-amber-400 border border-amber-500/40 shadow-sm shadow-amber-500/20'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <CalendarDays className="w-4 h-4 text-amber-400" />
              <span>Schedule & Syllabus (PDF)</span>
              <span className="px-1.5 py-0.2 text-[9px] bg-amber-500 text-black font-extrabold rounded-full uppercase">
                58 Tests
              </span>
            </button>

            {/* Tab 4: Challenges & Study Vault */}
            <button
              onClick={() => setActiveTab('resources')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer relative ${
                activeTab === 'resources'
                  ? 'bg-purple-500/15 text-purple-400 border border-purple-500/40 shadow-sm shadow-purple-500/20'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <BookOpen className="w-4 h-4 text-purple-400" />
              <span>Challenges & Study Vault</span>
              <span className="px-1.5 py-0.2 text-[9px] bg-purple-500/25 text-purple-300 border border-purple-500/40 rounded-full font-mono font-bold">
                {resources.length} PDFs
              </span>
            </button>

            {/* Tab 5: Question Screenshot Vault (Chapter-wise Ctrl+V & Revision) */}
            <button
              onClick={() => setActiveTab('snaps')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer relative ${
                activeTab === 'snaps'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/50 shadow-sm shadow-emerald-500/20'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Camera className="w-4 h-4 text-emerald-400" />
              <span>Question Snaps</span>
              <span className="px-1.5 py-0.2 text-[9px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-full font-mono font-bold">
                {chapterSnaps.length}
              </span>
            </button>

            {/* Tab 6: Admin Vault (Strictly Visible Only for Rajan CON668) */}
            {currentStudentId === 'CON668' && (
              <button
                onClick={() => {
                  setActiveTab('admin');
                  if (adminVerifiedPin) {
                    loadAdminStudents(adminVerifiedPin);
                  }
                }}
                className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer relative ${
                  activeTab === 'admin'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/60 shadow-sm shadow-amber-500/20'
                    : 'text-amber-300/80 hover:text-amber-200 hover:bg-amber-950/30 border border-amber-500/20'
                }`}
              >
                <Shield className="w-4 h-4 text-amber-400" />
                <span>Admin Vault</span>
                <span className="px-1.5 py-0.2 text-[9px] bg-amber-500/25 text-amber-300 border border-amber-500/40 rounded-full font-mono font-bold">
                  PINs
                </span>
              </button>
            )}

          </div>

          <div className="text-xs text-slate-400 hidden md:flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Target: <strong className="text-slate-200 font-semibold">JEE Main & Advanced 2027</strong></span>
          </div>
        </div>
      </div>

      {/* MAIN CONTENT AREA */}
      <main className="max-w-7xl mx-auto w-full px-6 py-6 flex-1">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3 text-slate-400">
            <RefreshCw className="w-8 h-8 animate-spin text-cyan-400" />
            <p className="text-sm">Loading test records...</p>
          </div>
        ) : activeTab === 'scoreboard' ? (
          /* ================= TAB 1: SCOREBOARD & TEST BREAKDOWN ================= */
          <div className="space-y-6">

            {/* ================= HERO MISSION CONTROL: JEE 2027 COUNTDOWN & STUDY TIMER ================= */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              
              {/* Card 1: JEE Main 2027 Live Countdown (7 cols on lg) */}
              <div className="lg:col-span-7 bg-gradient-to-br from-slate-900/90 via-[#0b1329]/80 to-purple-950/40 border border-cyan-500/30 rounded-2xl p-5 relative overflow-hidden backdrop-blur-md shadow-xl shadow-cyan-950/20">
                <div className="absolute top-0 right-0 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <Target className="w-4 h-4 text-cyan-400" />
                    <span className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                      🎯 Mission JEE 2027 Countdown
                    </span>
                  </div>
                  <span className="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-cyan-950/80 text-cyan-300 border border-cyan-800/60">
                    Target: 22 January 2027
                  </span>
                </div>

                {/* Big Digital Countdown Blocks */}
                <div className="grid grid-cols-4 gap-2 text-center my-2">
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl py-2 px-1">
                    <span className="text-2xl sm:text-3xl font-extrabold font-mono text-white block">
                      {countdown.days}
                    </span>
                    <span className="text-[9px] sm:text-[10px] uppercase font-bold text-slate-400 tracking-wider">Days</span>
                  </div>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl py-2 px-1">
                    <span className="text-2xl sm:text-3xl font-extrabold font-mono text-cyan-300 block">
                      {String(countdown.hours).padStart(2, '0')}
                    </span>
                    <span className="text-[9px] sm:text-[10px] uppercase font-bold text-slate-400 tracking-wider">Hours</span>
                  </div>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl py-2 px-1">
                    <span className="text-2xl sm:text-3xl font-extrabold font-mono text-purple-300 block">
                      {String(countdown.minutes).padStart(2, '0')}
                    </span>
                    <span className="text-[9px] sm:text-[10px] uppercase font-bold text-slate-400 tracking-wider">Mins</span>
                  </div>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl py-2 px-1">
                    <span className="text-2xl sm:text-3xl font-extrabold font-mono text-amber-300 block">
                      {String(countdown.seconds).padStart(2, '0')}
                    </span>
                    <span className="text-[9px] sm:text-[10px] uppercase font-bold text-slate-400 tracking-wider">Secs</span>
                  </div>
                </div>

                {/* Today's & Tomorrow's Quick Test Glance */}
                <div className="mt-3 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                    <span className="text-slate-400">Today:</span>
                    {todayTest ? (
                      <span className="font-bold text-amber-300 font-mono">
                        {todayTest.test} ({todayTest.date}) — {todayTest.physics.slice(0, 22)}...
                      </span>
                    ) : (
                      <span className="text-emerald-400 font-medium">🌴 Revision Day (No Test Scheduled)</span>
                    )}
                  </div>
                  {tomorrowTest && (
                    <span className="text-[11px] text-slate-400">
                      Tomorrow: <strong className="text-cyan-300 font-mono">{tomorrowTest.test}</strong>
                    </span>
                  )}
                </div>
              </div>

              {/* Card 2: Interactive Study Focus Timer & Stopwatch (5 cols on lg) */}
              <div className="lg:col-span-5 bg-gradient-to-br from-slate-900/90 via-[#0a1220]/80 to-emerald-950/30 border border-emerald-500/30 rounded-2xl p-5 relative overflow-hidden backdrop-blur-md shadow-xl shadow-emerald-950/20 flex flex-col justify-between">
                <div className="absolute top-0 right-0 w-48 h-48 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
                
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <Timer className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                      Study Session Timer
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1">
                      <Flame className="w-3 h-3 fill-amber-400 text-amber-400 animate-pulse" />
                      {studyStats?.current_streak || 1}d Streak
                    </span>
                  </div>

                  {/* Mode Switcher */}
                  <div className="flex items-center bg-slate-950/80 border border-slate-800 rounded-lg p-0.5">
                    <button
                      onClick={() => {
                        setIsTimerActive(false);
                        setTimerMode('stopwatch');
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-all cursor-pointer ${
                        timerMode === 'stopwatch' ? 'bg-emerald-500 text-black font-bold' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      ⏱️ Stopwatch
                    </button>
                    <button
                      onClick={() => {
                        setIsTimerActive(false);
                        setTimerMode('pomodoro');
                        setPomodoroRemaining(pomodoroDuration * 60);
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-all cursor-pointer ${
                        timerMode === 'pomodoro' ? 'bg-emerald-500 text-black font-bold' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      🍅 Pomodoro
                    </button>
                  </div>
                </div>

                {/* Timer Display & Controls */}
                <div className="my-1 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-3xl sm:text-4xl font-extrabold font-mono tracking-wider text-white">
                      {timerMode === 'stopwatch' ? (
                        formatTime(timerSeconds)
                      ) : (
                        formatTime(pomodoroRemaining)
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                      {isTimerActive ? (
                        <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> STUDYING NOW
                        </span>
                      ) : (
                        <span className="text-slate-500">PAUSED / READY</span>
                      )}
                      <span>•</span>
                      <span>Today: <strong className="text-slate-200 font-mono">{Math.floor(todayStudySeconds / 3600)}h {Math.floor((todayStudySeconds % 3600) / 60)}m</strong></span>
                    </div>
                    <div className="w-full bg-slate-950 h-1.5 rounded-full overflow-hidden border border-slate-800 mt-1.5 max-w-[200px]">
                      <div 
                        className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 rounded-full transition-all duration-300" 
                        style={{ width: `${Math.min(100, Math.round((todayStudySeconds / (studyStats?.today_goal_seconds || 21600)) * 100))}%` }}
                      />
                    </div>
                  </div>

                  {/* Controls */}
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setIsTimerActive(!isTimerActive)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md transition-all cursor-pointer ${
                        isTimerActive 
                          ? 'bg-amber-500 hover:bg-amber-400 text-black shadow-amber-500/20' 
                          : 'bg-emerald-500 hover:bg-emerald-400 text-black shadow-emerald-500/20 hover:scale-105 active:scale-95'
                      }`}
                    >
                      {isTimerActive ? <Pause className="w-3.5 h-3.5 fill-black" /> : <Play className="w-3.5 h-3.5 fill-black" />}
                      <span>{isTimerActive ? 'Pause' : 'Study'}</span>
                    </button>

                    <button
                      onClick={() => {
                        setIsTimerActive(false);
                        if (timerMode === 'stopwatch') setTimerSeconds(0);
                        else setPomodoroRemaining(pomodoroDuration * 60);
                      }}
                      className="p-2 rounded-xl bg-slate-950/80 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 cursor-pointer transition-colors"
                      title="Reset Timer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Pomodoro Presets (visible if in Pomodoro mode) */}
                {timerMode === 'pomodoro' && (
                  <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center gap-1.5">
                    <span className="text-[10px] text-slate-500">Preset:</span>
                    {[
                      { min: 25, label: '25m Focus' },
                      { min: 50, label: '50m Deep' },
                      { min: 10, label: '10m Break' }
                    ].map(p => (
                      <button
                        key={p.min}
                        onClick={() => {
                          setPomodoroDuration(p.min);
                          setPomodoroRemaining(p.min * 60);
                          setIsTimerActive(false);
                        }}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                          pomodoroDuration === p.min 
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold' 
                            : 'bg-slate-950/60 text-slate-400 hover:text-white border border-slate-800'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

            </div>

            {/* KPI STAT CARDS */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 relative overflow-hidden backdrop-blur-sm">
                <span className="text-xs font-medium text-slate-400">Average Score / Paper</span>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-2xl font-bold font-mono text-amber-300">{stats?.avg_marks}</span>
                  <span className="text-xs text-slate-500">Marks</span>
                </div>
                <div className="mt-2 text-[11px] text-slate-400">
                  Pattern: <strong className="text-slate-300 font-mono">DTS: 180M • RPT: 300M</strong>
                </div>
              </div>

              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 relative overflow-hidden backdrop-blur-sm">
                <span className="text-xs font-medium text-slate-400">Average Accuracy</span>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-2xl font-bold font-mono text-emerald-400">{stats?.avg_accuracy}%</span>
                </div>
                <div className="mt-2 text-[11px] text-slate-400">
                  From completed tests
                </div>
              </div>

              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 relative overflow-hidden backdrop-blur-sm">
                <span className="text-xs font-medium text-slate-400">Tests Attempted</span>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-2xl font-bold font-mono text-cyan-300">{stats?.total_attempted_tests}</span>
                  <span className="text-xs text-slate-500">of {stats?.total_tests} papers</span>
                </div>
                <div className="mt-2 text-[11px] text-amber-400">
                  1 Unattempted (DTS-06)
                </div>
              </div>

              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 relative overflow-hidden backdrop-blur-sm">
                <span className="text-xs font-medium text-slate-400">Highest Score</span>
                {(() => {
                  const topTest = tests.reduce((max, t) => (t.marks_obtained > (max?.marks_obtained || 0) ? t : max), null);
                  const topMax = getTestMaxMarks(topTest);
                  return (
                    <>
                      <div className="flex items-baseline gap-1 mt-1">
                        <span className="text-2xl font-bold font-mono text-emerald-400">
                          {topTest?.marks_obtained || stats?.max_marks_obtained || 0}
                        </span>
                        <span className="text-xs text-slate-500">/ {topMax}</span>
                      </div>
                      <div className="mt-2 text-[11px] text-slate-400">
                        {topTest ? `${topTest.title} (${topTest.marks_obtained}/${topMax} Marks)` : 'DTS - 02 (110 Marks)'}
                      </div>
                    </>
                  );
                })()}
              </div>

            </div>

            {/* ================= COMPACT ANIMATED DTS TEST CALENDAR ================= */}
            <div className="bg-gradient-to-r from-slate-900/90 via-[#0d1629] to-slate-900/90 border border-cyan-500/30 rounded-2xl p-4 sm:p-5 backdrop-blur-md shadow-xl relative overflow-hidden">
              <div className="absolute top-0 right-0 w-80 h-80 bg-cyan-500/5 rounded-full blur-3xl pointer-events-none" />

              {/* Calendar Header with Month Navigation & Today Jump */}
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-cyan-500/10 border border-cyan-500/30 rounded-xl text-cyan-400">
                    <CalendarDays className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-white tracking-wide">
                        DTS 58-Test Animated Calendar
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-cyan-400 animate-pulse" />
                        58 Tests Series
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Click any day to preview scheduled DTS syllabus, test status, and completed test scores.
                    </p>
                  </div>
                </div>

                {/* Month Switcher Controls */}
                <div className="flex items-center gap-2 bg-slate-950/80 border border-slate-800 rounded-xl px-2.5 py-1.5 shadow-sm">
                  <button
                    onClick={() => {
                      setCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
                    }}
                    className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-all hover:scale-105 active:scale-95 cursor-pointer"
                    title="Previous Month"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <span className="font-mono font-bold text-xs text-white min-w-[120px] text-center">
                    {calendarMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                  </span>

                  <button
                    onClick={() => {
                      setCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
                    }}
                    className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-all hover:scale-105 active:scale-95 cursor-pointer"
                    title="Next Month"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <div className="h-4 w-px bg-slate-800 mx-1" />

                  <button
                    onClick={() => {
                      const today = new Date();
                      setCalendarMonth(today);
                      setSelectedCalendarDate(getLocalDateString(today));
                    }}
                    className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 hover:bg-cyan-500/30 transition-all cursor-pointer active:scale-95"
                  >
                    Today
                  </button>
                </div>
              </div>

              {/* 2-Column Split: Left Animated Grid | Right Selected Day Preview */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                
                {/* Left: Compact Animated Calendar Grid (6 cols) */}
                <div className="lg:col-span-6 bg-slate-950/60 border border-slate-800/80 rounded-xl p-3.5 flex flex-col justify-between">
                  {/* Weekday Row */}
                  <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
                    {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d, idx) => (
                      <span 
                        key={d} 
                        className={`text-[10px] font-bold tracking-wider uppercase py-1 ${idx === 0 ? 'text-rose-400/80' : 'text-slate-400'}`}
                      >
                        {d}
                      </span>
                    ))}
                  </div>

                  {/* Calendar Days Matrix */}
                  {(() => {
                    const cYear = calendarMonth.getFullYear();
                    const cMonth = calendarMonth.getMonth();
                    const firstDayIdx = new Date(cYear, cMonth, 1).getDay();
                    const totalDays = new Date(cYear, cMonth + 1, 0).getDate();
                    const prevMonthTotalDays = new Date(cYear, cMonth, 0).getDate();

                    // Prebuild schedule map for quick lookup
                    const schedMap = {};
                    (schedule || []).forEach(s => {
                      if (s.date) schedMap[s.date] = s;
                    });

                    // Build cells
                    const cells = [];
                    // Prev month padding
                    for (let i = firstDayIdx - 1; i >= 0; i--) {
                      const dayNum = prevMonthTotalDays - i;
                      const prevDate = new Date(cYear, cMonth - 1, dayNum);
                      const dStr = getLocalDateString(prevDate);
                      cells.push({ day: dayNum, dateStr: dStr, isCurrentMonth: false, test: schedMap[dStr] });
                    }
                    // Current month days
                    for (let d = 1; d <= totalDays; d++) {
                      const curDate = new Date(cYear, cMonth, d);
                      const dStr = getLocalDateString(curDate);
                      cells.push({ day: d, dateStr: dStr, isCurrentMonth: true, test: schedMap[dStr] });
                    }
                    // Next month padding to fill grid
                    let nextD = 1;
                    while (cells.length % 7 !== 0 || cells.length < 35) {
                      const nextDate = new Date(cYear, cMonth + 1, nextD);
                      const dStr = getLocalDateString(nextDate);
                      cells.push({ day: nextD, dateStr: dStr, isCurrentMonth: false, test: schedMap[dStr] });
                      nextD++;
                    }

                    return (
                      <div className="grid grid-cols-7 gap-1">
                        {cells.map((cell, idx) => {
                          const isToday = cell.dateStr === currentDateStr;
                          const isSelected = cell.dateStr === selectedCalendarDate;
                          const test = cell.test;
                          const hasTest = !!test;
                          const isCompleted = test && (test.status === 'completed' || (test.marks_obtained !== null && test.marks_obtained !== undefined));
                          const isTodayTest = test && (test.status === 'today' || test.is_today || cell.dateStr === currentDateStr);

                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setSelectedCalendarDate(cell.dateStr)}
                              className={`h-11 rounded-lg p-1 flex flex-col items-center justify-between transition-all duration-150 cursor-pointer relative ${
                                isSelected
                                  ? 'bg-purple-600/25 border-2 border-purple-400 shadow-md shadow-purple-500/25 scale-105 z-10'
                                  : isToday
                                  ? 'bg-cyan-500/20 border border-cyan-400 text-cyan-200 shadow-sm shadow-cyan-500/20 hover:scale-105'
                                  : hasTest
                                  ? isCompleted
                                    ? 'bg-emerald-950/30 border border-emerald-500/40 hover:border-emerald-400 hover:bg-emerald-900/30 hover:scale-105'
                                    : isTodayTest
                                    ? 'bg-amber-950/40 border border-amber-500 hover:border-amber-400 hover:bg-amber-900/40 hover:scale-105 animate-pulse'
                                    : 'bg-slate-900/80 border border-slate-800 hover:border-slate-700 hover:bg-slate-800/60 hover:scale-105'
                                  : cell.isCurrentMonth
                                  ? 'bg-slate-900/40 border border-slate-800/40 hover:bg-slate-800/50 hover:border-slate-700 text-slate-300'
                                  : 'bg-slate-950/20 border border-transparent text-slate-600 opacity-40'
                              }`}
                            >
                              <div className="flex items-center justify-between w-full px-0.5">
                                <span className={`text-[11px] font-mono leading-none ${
                                  isSelected 
                                    ? 'font-extrabold text-purple-200' 
                                    : isToday 
                                    ? 'font-bold text-cyan-300' 
                                    : cell.isCurrentMonth 
                                    ? 'font-medium text-slate-300' 
                                    : 'text-slate-600'
                                }`}>
                                  {cell.day}
                                </span>

                                {isCompleted && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" title="Completed" />
                                )}
                                {isTodayTest && !isCompleted && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" title="Today's Test" />
                                )}
                              </div>

                              {/* Tiny DTS label badge if day has test */}
                              {hasTest ? (
                                <span className={`text-[8px] font-mono font-bold leading-none px-1 py-0.5 rounded ${
                                  isCompleted
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : isTodayTest
                                    ? 'bg-amber-500/30 text-amber-200'
                                    : 'bg-slate-800 text-amber-400/90'
                                }`}>
                                  {(test.test || test.title || '').replace('DTS - ', 'T').replace('DTS-', 'T')}
                                </span>
                              ) : (
                                <span className="h-1" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}

                  {/* Legend underneath calendar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-2.5 border-t border-slate-800/80 text-[10px] text-slate-400">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-cyan-400 ring-1 ring-cyan-300" /> Today
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" /> Completed DTS
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-amber-400" /> Today/Active DTS
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-purple-400" /> Selected Day
                    </span>
                  </div>
                </div>

                {/* Right: Selected Day Details Card (6 cols) */}
                {(() => {
                  const selectedSched = (schedule || []).find(s => s.date === selectedCalendarDate);
                  const selectedDateObj = new Date(selectedCalendarDate + 'T00:00:00');
                  const dateLabel = isNaN(selectedDateObj.getTime()) 
                    ? selectedCalendarDate 
                    : selectedDateObj.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

                  const isTodaySelected = selectedCalendarDate === currentDateStr;

                  return (
                    <div className="lg:col-span-6 bg-slate-950/80 border border-slate-800 rounded-xl p-4 flex flex-col justify-between space-y-3 shadow-inner">
                      {/* Top Header of Selected Date */}
                      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-800">
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                            📅 Selected Day Schedule
                          </span>
                          <h4 className="text-sm font-bold text-white flex items-center gap-2 mt-0.5">
                            {dateLabel}
                            {isTodaySelected && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                                TODAY
                              </span>
                            )}
                          </h4>
                        </div>

                        {selectedSched && (
                          <div className="text-right">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                              {selectedSched.phase || 'Phase 1'}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Content: Test Details OR Rest / Study Day */}
                      {selectedSched ? (
                        <div className="space-y-2.5 flex-1">
                          {/* Test Title & Status Badge */}
                          <div className="flex items-center justify-between p-2.5 bg-slate-900/90 border border-slate-800 rounded-xl">
                            <div className="flex items-center gap-2">
                              <Target className="w-4 h-4 text-amber-400" />
                              <span className="font-bold text-sm text-white">{selectedSched.test || selectedSched.title}</span>
                            </div>

                            {selectedSched.status === 'completed' || (selectedSched.marks_obtained !== null && selectedSched.marks_obtained !== undefined) ? (
                              <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                                <CheckCircle className="w-3.5 h-3.5" />
                                {selectedSched.marks_obtained !== null ? `${selectedSched.marks_obtained} / 180 Marks` : 'Completed'}
                              </span>
                            ) : selectedSched.status === 'today' || isTodaySelected ? (
                              <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1 animate-pulse">
                                <Flame className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                                Today's Scheduled Test
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-slate-800 text-slate-300 border border-slate-700">
                                ⏳ Scheduled Test
                              </span>
                            )}
                          </div>

                          {/* 3-Subject Syllabus Breakdown */}
                          <div className="space-y-2 text-xs">
                            <div className="p-2 rounded-lg bg-sky-950/20 border border-sky-800/40">
                              <span className="text-[10px] font-bold text-sky-400 flex items-center gap-1 mb-0.5">
                                <Atom className="w-3 h-3" /> Physics Syllabus
                              </span>
                              <p className="text-[11px] text-slate-300 leading-relaxed font-sans">
                                {selectedSched.physics || 'Full Syllabus / Review'}
                              </p>
                            </div>

                            <div className="p-2 rounded-lg bg-emerald-950/20 border border-emerald-800/40">
                              <span className="text-[10px] font-bold text-emerald-400 flex items-center gap-1 mb-0.5">
                                <FlaskConical className="w-3 h-3" /> Chemistry Syllabus
                              </span>
                              <p className="text-[11px] text-slate-300 leading-relaxed font-sans">
                                {selectedSched.chemistry || 'Full Syllabus / Review'}
                              </p>
                            </div>

                            <div className="p-2 rounded-lg bg-purple-950/20 border border-purple-800/40">
                              <span className="text-[10px] font-bold text-purple-400 flex items-center gap-1 mb-0.5">
                                <Calculator className="w-3 h-3" /> Mathematics Syllabus
                              </span>
                              <p className="text-[11px] text-slate-300 leading-relaxed font-sans">
                                {selectedSched.maths || 'Full Syllabus / Review'}
                              </p>
                            </div>
                          </div>

                          {/* Action Button */}
                          <button
                            onClick={() => {
                              setActiveTab('schedule');
                              setScheduleSearch(selectedSched.test || '');
                            }}
                            className="w-full mt-1 py-1.5 px-3 rounded-lg text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                          >
                            <span>Open in Full 58-Test Schedule Tab</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex-1 flex flex-col justify-center items-center text-center p-4 bg-slate-900/40 border border-dashed border-slate-800 rounded-xl space-y-2.5">
                          <div className="p-2.5 bg-slate-800/60 rounded-full text-slate-400">
                            <BookOpen className="w-6 h-6 text-cyan-400" />
                          </div>
                          <div>
                            <h5 className="text-xs font-bold text-white">Self-Study & Revision Day</h5>
                            <p className="text-[11px] text-slate-400 max-w-xs mt-1">
                              No DTS test scheduled for this date. Perfect day for solving JEE 2027 Challenges, reviewing past test mistakes, or hitting subject targets!
                            </p>
                          </div>
                          <button
                            onClick={() => setActiveTab('todos')}
                            className="mt-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/40 flex items-center gap-1.5 transition-all cursor-pointer"
                          >
                            <ListTodo className="w-3.5 h-3.5" />
                            <span>Go to Subject To-Do Tracker</span>
                          </button>
                        </div>
                      )}

                    </div>
                  );
                })()}

              </div>
            </div>

            {/* SUBJECT-WISE GAUGES */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              
              {/* Physics */}
              <div className="bg-[#0b1326]/60 border border-sky-900/40 rounded-2xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Atom className="w-4 h-4 text-sky-400" />
                    <span className="text-xs font-bold text-sky-300">Physics Average</span>
                  </div>
                  <span className="text-sm font-bold font-mono text-sky-400">{stats?.avg_physics} / 60</span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-sky-400 h-1.5 rounded-full" style={{ width: `${Math.min(100, ((stats?.avg_physics || 0) / 60) * 100)}%` }} />
                </div>
              </div>

              {/* Chemistry */}
              <div className="bg-[#0b1c1d]/60 border border-emerald-900/40 rounded-2xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <FlaskConical className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-bold text-emerald-300">Chemistry Average</span>
                  </div>
                  <span className="text-sm font-bold font-mono text-emerald-400">{stats?.avg_chemistry} / 60</span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-emerald-400 h-1.5 rounded-full" style={{ width: `${Math.min(100, ((stats?.avg_chemistry || 0) / 60) * 100)}%` }} />
                </div>
              </div>

              {/* Mathematics */}
              <div className="bg-[#140f26]/60 border border-purple-900/40 rounded-2xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Calculator className="w-4 h-4 text-purple-400" />
                    <span className="text-xs font-bold text-purple-300">Mathematics Average</span>
                  </div>
                  <span className="text-sm font-bold font-mono text-purple-400">{stats?.avg_maths} / 60</span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-purple-400 h-1.5 rounded-full" style={{ width: `${Math.min(100, ((stats?.avg_maths || 0) / 60) * 100)}%` }} />
                </div>
              </div>

            </div>

            {/* PERFORMANCE TREND CHART */}
            <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-5 backdrop-blur-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-200">Score & Subject Progression</h3>
                  <p className="text-xs text-slate-400">Comparison across all completed test papers</p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-amber-400 inline-block"/> Total</span>
                  <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-sky-400 inline-block"/> Physics</span>
                  <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-emerald-400 inline-block"/> Chemistry</span>
                  <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-purple-400 inline-block"/> Maths</span>
                </div>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="name" stroke="#64748b" tick={{ fontSize: 11 }} />
                    <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#090d16', borderColor: '#334155', borderRadius: '12px', fontSize: '12px' }}
                    />
                    <Line type="monotone" dataKey="Total" stroke="#f59e0b" strokeWidth={3} dot={{ r: 4 }} />
                    <Line type="monotone" dataKey="Physics" stroke="#38bdf8" strokeWidth={2} />
                    <Line type="monotone" dataKey="Chemistry" stroke="#34d399" strokeWidth={2} />
                    <Line type="monotone" dataKey="Maths" stroke="#a78bfa" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* TESTS TABLE WITH REAL ACCURACY AND EDIT OPTION */}
            <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl overflow-hidden">
              <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-200">Daily Test Papers & Subject Breakdown</h3>
                  <p className="text-xs text-slate-400">Click the pencil icon on any test to verify or update your exact subject marks</p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-slate-950/70 text-slate-400 font-semibold border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-4 font-sans">Test Paper</th>
                      <th className="py-3 px-4 font-sans">Date</th>
                      <th className="py-3 px-4 text-center">Total Marks</th>
                      <th className="py-3 px-4 text-center text-sky-400">Physics</th>
                      <th className="py-3 px-4 text-center text-emerald-400">Chemistry</th>
                      <th className="py-3 px-4 text-center text-purple-400">Maths</th>
                      <th className="py-3 px-4 text-center text-rose-400">Wrong</th>
                      <th className="py-3 px-4 text-center font-sans">Status</th>
                      <th className="py-3 px-4 text-right font-sans">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {tests.map(t => {
                      const isUnattempted = t.status === 'Unattempted';
                      return (
                        <tr key={t.id} className="hover:bg-slate-800/30">
                          <td className="py-3 px-4 font-sans font-semibold text-slate-200 flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${isUnattempted ? 'bg-amber-400' : 'bg-emerald-400'}`} />
                            <span>{t.title}</span>
                            {isRptOrRbt(t) ? (
                              <span className="px-1.5 py-0.2 rounded text-[9px] bg-purple-950/90 text-purple-300 border border-purple-800/80 font-bold font-mono">
                                300 M
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.2 rounded text-[9px] bg-cyan-950/80 text-cyan-400 border border-cyan-800/60 font-mono">
                                180 M
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-400 font-sans">{t.date}</td>
                          
                          <td className="py-3 px-4 text-center">
                            {isUnattempted ? (
                              <span className="text-slate-500 font-sans italic">Not Attempted</span>
                            ) : (
                              <span className="font-bold text-amber-300 text-sm">{t.marks_obtained} / {getTestMaxMarks(t)}</span>
                            )}
                          </td>

                          <td className="py-3 px-4 text-center text-sky-300 font-bold">
                            {isUnattempted ? '—' : t.physics_marks}
                          </td>
                          <td className="py-3 px-4 text-center text-emerald-300 font-bold">
                            {isUnattempted ? '—' : t.chemistry_marks}
                          </td>
                          <td className="py-3 px-4 text-center text-purple-300 font-bold">
                            {isUnattempted ? '—' : t.maths_marks}
                          </td>

                          <td className="py-3 px-4 text-center text-rose-400 font-bold">
                            {t.wrong_count}
                          </td>

                          <td className="py-3 px-4 text-center font-sans">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              t.status === 'Absent' ? 'bg-rose-500/15 text-rose-300 border border-rose-500/40' :
                              isUnattempted ? 'bg-amber-500/10 text-amber-300 border border-amber-500/30' : 
                              'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30'
                            }`}>
                              {t.status}
                            </span>
                          </td>

                          <td className="py-3 px-4 text-right font-sans">
                            <button
                              onClick={() => {
                                setEditingTest(t);
                                setEditForm({
                                  physics: t.physics_marks || '',
                                  chemistry: t.chemistry_marks || '',
                                  maths: t.maths_marks || '',
                                  total: t.marks_obtained || '',
                                  status: t.status || 'Completed'
                                });
                              }}
                              className="px-2.5 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 text-cyan-300 rounded-lg border border-slate-700 inline-flex items-center gap-1 cursor-pointer"
                              title="Edit Exact Subject Marks"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Edit Marks</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        ) : activeTab === 'todos' ? (
          /* ================= TAB 2: 3-COLUMN SUBJECT TO-DO TRACKER ================= */
          <div className="space-y-6">
            
            {/* Header overview card */}
            <div className="bg-gradient-to-r from-slate-900 via-[#0d1527] to-slate-900 border border-slate-800 rounded-2xl p-5 backdrop-blur-sm shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <ListTodo className="w-5 h-5 text-cyan-400" />
                    <span>Subject-Wise Study Planner & Daily To-Do Tracker</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Manage revision, practice problem sets, and syllabus targets with instant checkbox toggles and in-place editing across all 3 subjects.
                  </p>
                </div>

                {/* Global KPI Summary */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="px-3 py-1.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs flex items-center gap-2">
                    <span className="text-slate-400">Total Tasks:</span>
                    <span className="font-mono font-bold text-white">{todos.length}</span>
                  </div>
                  <div className="px-3 py-1.5 rounded-xl bg-emerald-950/40 border border-emerald-800/50 text-xs flex items-center gap-2">
                    <span className="text-emerald-400">Completed:</span>
                    <span className="font-mono font-bold text-emerald-300">{todos.filter(t => t.completed).length}</span>
                  </div>
                  <div className="px-3 py-1.5 rounded-xl bg-amber-950/40 border border-amber-800/50 text-xs flex items-center gap-2">
                    <span className="text-amber-400">Pending:</span>
                    <span className="font-mono font-bold text-amber-300">{todos.filter(t => !t.completed).length}</span>
                  </div>
                  <div className="px-3 py-1.5 rounded-xl bg-cyan-950/40 border border-cyan-800/50 text-xs flex items-center gap-2">
                    <span className="text-cyan-400">Progress:</span>
                    <span className="font-mono font-bold text-cyan-300">
                      {todos.length > 0 ? Math.round((todos.filter(t => t.completed).length / todos.length) * 100) : 0}%
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 3-COLUMN SUBJECT GRID */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {[
                {
                  id: 'Physics',
                  title: 'Physics',
                  icon: Atom,
                  color: 'cyan',
                  accentText: 'text-cyan-400',
                  accentBg: 'bg-cyan-500',
                  accentBorder: 'border-cyan-500/40',
                  headerBg: 'from-cyan-950/40 to-slate-900/80',
                  tagColor: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
                  checkColor: 'bg-cyan-500 border-cyan-400 text-black',
                  placeholder: 'Add Physics task or chapter...',
                },
                {
                  id: 'Chemistry',
                  title: 'Chemistry',
                  icon: FlaskConical,
                  color: 'emerald',
                  accentText: 'text-emerald-400',
                  accentBg: 'bg-emerald-500',
                  accentBorder: 'border-emerald-500/40',
                  headerBg: 'from-emerald-950/40 to-slate-900/80',
                  tagColor: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
                  checkColor: 'bg-emerald-500 border-emerald-400 text-black',
                  placeholder: 'Add Chemistry task or topic...',
                },
                {
                  id: 'Mathematics',
                  title: 'Mathematics',
                  icon: Calculator,
                  color: 'purple',
                  accentText: 'text-purple-400',
                  accentBg: 'bg-purple-500',
                  accentBorder: 'border-purple-500/40',
                  headerBg: 'from-purple-950/40 to-slate-900/80',
                  tagColor: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
                  checkColor: 'bg-purple-500 border-purple-400 text-white',
                  placeholder: 'Add Mathematics problem set...',
                }
              ].map(col => {
                const IconComponent = col.icon;
                const colTodos = todos.filter(t => (t.subject || '').trim().toLowerCase() === col.id.toLowerCase());
                const pendingTodos = colTodos.filter(t => !t.completed);
                const completedTodos = colTodos.filter(t => t.completed);
                const colPercent = colTodos.length > 0 ? Math.round((completedTodos.length / colTodos.length) * 100) : 0;

                return (
                  <div 
                    key={col.id} 
                    className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 flex flex-col gap-4 shadow-lg hover:border-slate-700/80 transition-all"
                  >
                    {/* Subject Column Header */}
                    <div className={`p-3.5 rounded-xl bg-gradient-to-r ${col.headerBg} border ${col.accentBorder}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className={`p-2 rounded-lg bg-slate-950/80 border border-slate-800 ${col.accentText}`}>
                            <IconComponent className="w-5 h-5" />
                          </div>
                          <div>
                            <h3 className="font-bold text-sm text-white tracking-wide">{col.title}</h3>
                            <span className="text-[11px] text-slate-400">
                              {completedTodos.length} / {colTodos.length} Completed
                            </span>
                          </div>
                        </div>
                        <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-slate-950/80 border border-slate-800 ${col.accentText}`}>
                          {colPercent}%
                        </span>
                      </div>

                      {/* Subject Progress bar */}
                      <div className="w-full bg-slate-950/80 rounded-full h-1.5 mt-3 overflow-hidden border border-slate-800/60">
                        <div 
                          className={`h-full ${col.accentBg} transition-all duration-500`} 
                          style={{ width: `${colPercent}%` }} 
                        />
                      </div>
                    </div>

                    {/* Quick Add Task Input Card */}
                    <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3 space-y-2.5">
                      <div className="relative">
                        <input
                          type="text"
                          value={newTodoText[col.id] || ''}
                          onChange={(e) => setNewTodoText(prev => ({ ...prev, [col.id]: e.target.value }))}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleCreateTodo(col.id);
                            }
                          }}
                          placeholder={col.placeholder}
                          className="w-full bg-slate-900/90 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-500 transition-colors"
                        />
                      </div>

                      {/* Category, Priority & Add Button */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {/* Category select */}
                          <select
                            value={newTodoCategory[col.id] || 'Practice'}
                            onChange={(e) => setNewTodoCategory(prev => ({ ...prev, [col.id]: e.target.value }))}
                            className="bg-slate-900 border border-slate-800 rounded-md px-2 py-1 text-[11px] text-slate-300 outline-none cursor-pointer"
                          >
                            <option value="Practice">Practice</option>
                            <option value="Theory">Theory</option>
                            <option value="PYQs">PYQs</option>
                            <option value="Revision">Revision</option>
                            <option value="DTS Test">DTS Test</option>
                          </select>

                          {/* Priority select */}
                          <select
                            value={newTodoPriority[col.id] || 'Medium'}
                            onChange={(e) => setNewTodoPriority(prev => ({ ...prev, [col.id]: e.target.value }))}
                            className="bg-slate-900 border border-slate-800 rounded-md px-2 py-1 text-[11px] text-slate-300 outline-none cursor-pointer"
                          >
                            <option value="High">🔴 High</option>
                            <option value="Medium">🟡 Med</option>
                            <option value="Low">🟢 Low</option>
                          </select>
                        </div>

                        <button
                          onClick={() => handleCreateTodo(col.id)}
                          className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1 cursor-pointer transition-all ${col.tagColor} hover:scale-[1.03] active:scale-[0.97]`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add</span>
                        </button>
                      </div>
                    </div>

                    {/* Task List Container */}
                    <div className="space-y-2 flex-1 min-h-[220px]">
                      {colTodos.length === 0 ? (
                        <div className="text-center py-10 text-slate-500 border border-dashed border-slate-800/80 rounded-xl space-y-2">
                          <CheckSquare className="w-6 h-6 mx-auto opacity-40" />
                          <p className="text-xs">No tasks added for {col.title} yet.</p>
                          <p className="text-[11px] text-slate-600">Type above and press Enter to add one.</p>
                        </div>
                      ) : (
                        <>
                          {/* Pending Tasks */}
                          {pendingTodos.length > 0 && (
                            <div className="space-y-2">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 px-1">
                                Pending ({pendingTodos.length})
                              </span>
                              {pendingTodos.map(task => (
                                <div 
                                  key={task.id}
                                  className="group bg-slate-950/60 hover:bg-slate-950/90 border border-slate-800/90 hover:border-slate-700/80 rounded-xl p-3 transition-all flex flex-col gap-2"
                                >
                                  <div className="flex items-start gap-2.5">
                                    {/* Interactive Checkbox in front */}
                                    <button
                                      type="button"
                                      onClick={() => handleToggleTodo(task.id, task.completed)}
                                      className="mt-0.5 w-4.5 h-4.5 rounded border border-slate-700 hover:border-cyan-400 bg-slate-900 flex items-center justify-center transition-all cursor-pointer flex-shrink-0"
                                      title="Mark as completed"
                                    >
                                      {task.completed ? <Check className="w-3.5 h-3.5 text-cyan-400 stroke-[3]" /> : null}
                                    </button>

                                    {/* Task Text or Inline Edit Input */}
                                    {editingTodoId === task.id ? (
                                      <div className="flex-1 flex flex-col gap-2">
                                        <input
                                          autoFocus
                                          type="text"
                                          value={editingTodoText}
                                          onChange={(e) => setEditingTodoText(e.target.value)}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') handleSaveEditTodo(task.id);
                                            if (e.key === 'Escape') setEditingTodoId(null);
                                          }}
                                          className="w-full bg-slate-900 border border-cyan-500 rounded px-2.5 py-1 text-xs text-white outline-none"
                                        />
                                        <div className="flex items-center gap-1.5">
                                          <button
                                            onClick={() => handleSaveEditTodo(task.id)}
                                            className="px-2 py-0.5 bg-emerald-500 text-black text-[10px] font-bold rounded flex items-center gap-1 hover:bg-emerald-400 cursor-pointer"
                                          >
                                            <Save className="w-3 h-3" /> Save
                                          </button>
                                          <button
                                            onClick={() => setEditingTodoId(null)}
                                            className="px-2 py-0.5 bg-slate-800 text-slate-300 text-[10px] rounded flex items-center gap-1 hover:bg-slate-700 cursor-pointer"
                                          >
                                            <X className="w-3 h-3" /> Cancel
                                          </button>
                                        </div>
                                      </div>
                                    ) : (
                                      <div 
                                        onDoubleClick={() => handleStartEditTodo(task)}
                                        className="flex-1 text-xs text-slate-200 leading-relaxed font-normal select-text cursor-text"
                                        title="Double click to edit"
                                      >
                                        {task.text}
                                      </div>
                                    )}

                                    {/* Action Buttons (Edit & Delete) */}
                                    {editingTodoId !== task.id && (
                                      <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
                                        <button
                                          onClick={() => handleStartEditTodo(task)}
                                          className="p-1 text-slate-400 hover:text-cyan-400 rounded hover:bg-slate-800 cursor-pointer transition-colors"
                                          title="Edit task text inline"
                                        >
                                          <Edit2 className="w-3 h-3" />
                                        </button>
                                        <button
                                          onClick={() => handleDeleteTodo(task.id)}
                                          className="p-1 text-slate-400 hover:text-rose-400 rounded hover:bg-slate-800 cursor-pointer transition-colors"
                                          title="Delete task"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      </div>
                                    )}
                                  </div>

                                  {/* Task Badges footer */}
                                  <div className="flex items-center justify-between text-[10px] pt-1 border-t border-slate-900">
                                    <span className={`px-2 py-0.5 rounded border ${col.tagColor}`}>
                                      {task.category || 'Practice'}
                                    </span>
                                    <span className={`flex items-center gap-1 ${
                                      task.priority === 'High' ? 'text-rose-400' : task.priority === 'Medium' ? 'text-amber-400' : 'text-slate-400'
                                    }`}>
                                      <span className={`w-1.5 h-1.5 rounded-full ${
                                        task.priority === 'High' ? 'bg-rose-500' : task.priority === 'Medium' ? 'bg-amber-500' : 'bg-slate-500'
                                      }`} />
                                      {task.priority || 'Medium'}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Completed Tasks */}
                          {completedTodos.length > 0 && (
                            <div className="space-y-2 pt-2 border-t border-slate-800/80">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400/80 px-1 flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" /> Completed ({completedTodos.length})
                              </span>
                              {completedTodos.map(task => (
                                <div 
                                  key={task.id}
                                  className="group bg-slate-950/30 hover:bg-slate-950/60 border border-slate-900 rounded-xl p-3 transition-all flex flex-col gap-1.5 opacity-75 hover:opacity-100"
                                >
                                  <div className="flex items-start gap-2.5">
                                    {/* Active Checked Box */}
                                    <button
                                      type="button"
                                      onClick={() => handleToggleTodo(task.id, task.completed)}
                                      className={`mt-0.5 w-4.5 h-4.5 rounded border ${col.checkColor} flex items-center justify-center transition-all cursor-pointer flex-shrink-0`}
                                      title="Click to uncheck"
                                    >
                                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                                    </button>

                                    {/* Strikethrough Text or Inline Edit Input */}
                                    {editingTodoId === task.id ? (
                                      <div className="flex-1 flex flex-col gap-2">
                                        <input
                                          autoFocus
                                          type="text"
                                          value={editingTodoText}
                                          onChange={(e) => setEditingTodoText(e.target.value)}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') handleSaveEditTodo(task.id);
                                            if (e.key === 'Escape') setEditingTodoId(null);
                                          }}
                                          className="w-full bg-slate-900 border border-cyan-500 rounded px-2.5 py-1 text-xs text-white outline-none"
                                        />
                                        <div className="flex items-center gap-1.5">
                                          <button
                                            onClick={() => handleSaveEditTodo(task.id)}
                                            className="px-2 py-0.5 bg-emerald-500 text-black text-[10px] font-bold rounded flex items-center gap-1 hover:bg-emerald-400 cursor-pointer"
                                          >
                                            <Save className="w-3 h-3" /> Save
                                          </button>
                                          <button
                                            onClick={() => setEditingTodoId(null)}
                                            className="px-2 py-0.5 bg-slate-800 text-slate-300 text-[10px] rounded flex items-center gap-1 hover:bg-slate-700 cursor-pointer"
                                          >
                                            <X className="w-3 h-3" /> Cancel
                                          </button>
                                        </div>
                                      </div>
                                    ) : (
                                      <div 
                                        onDoubleClick={() => handleStartEditTodo(task)}
                                        className="flex-1 text-xs text-slate-500 line-through leading-relaxed cursor-text"
                                        title="Double click to edit"
                                      >
                                        {task.text}
                                      </div>
                                    )}

                                    {/* Action Buttons */}
                                    {editingTodoId !== task.id && (
                                      <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
                                        <button
                                          onClick={() => handleStartEditTodo(task)}
                                          className="p-1 text-slate-500 hover:text-cyan-400 rounded hover:bg-slate-800 cursor-pointer transition-colors"
                                          title="Edit task text inline"
                                        >
                                          <Edit2 className="w-3 h-3" />
                                        </button>
                                        <button
                                          onClick={() => handleDeleteTodo(task.id)}
                                          className="p-1 text-slate-500 hover:text-rose-400 rounded hover:bg-slate-800 cursor-pointer transition-colors"
                                          title="Delete task"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      </div>
                                    )}
                                  </div>

                                  <div className="flex items-center justify-between text-[10px] pt-1">
                                    <span className="text-slate-500 font-mono">
                                      {task.category || 'Practice'}
                                    </span>
                                    <span className="text-emerald-500/80 font-mono text-[9px]">
                                      Completed
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

          </div>
        ) : activeTab === 'schedule' ? (
          /* ================= TAB 3: TEST SCHEDULE & SYLLABUS ================= */
          <div className="space-y-6">
            
            {/* Header banner */}
            <div className="bg-gradient-to-r from-cyan-950/40 via-slate-900/60 to-purple-950/40 border border-cyan-800/50 rounded-2xl p-5 backdrop-blur-sm">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <CalendarDays className="w-5 h-5 text-cyan-400" />
                    <h2 className="text-base font-bold text-white tracking-wide">
                      Daily Test Series (DTS) — Class 12 JEE Schedule
                    </h2>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Extracted from your official coaching schedule: 16 November 2026 to 16 January 2027
                  </p>
                </div>

                {/* Dynamic Today & Tomorrow Spotlight Badges */}
                <div className="flex flex-wrap items-center gap-3">
                  {todayTest ? (
                    <div className="bg-amber-500/15 border border-amber-500/50 rounded-xl px-4 py-2 flex items-center gap-3 shadow-lg shadow-amber-500/10">
                      <div className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
                      <div>
                        <span className="text-[10px] uppercase font-bold text-amber-300 tracking-wider block">⚡ Today's Test</span>
                        <span className="text-sm font-bold font-mono text-white">{todayTest.test} ({todayTest.date})</span>
                      </div>
                      <button
                        onClick={() => {
                          const existing = tests.find(t => t.id === todayTest.id);
                          setEditingTest(existing || {
                            id: todayTest.id,
                            title: todayTest.test,
                            date: todayTest.date,
                            max_marks: getTestMaxMarks(todayTest),
                            total_questions: isRptOrRbt(todayTest) ? 75 : 45,
                            marks_obtained: 0,
                            status: 'Completed'
                          });
                          setEditForm({
                            physics: existing?.physics_marks || '',
                            chemistry: existing?.chemistry_marks || '',
                            maths: existing?.maths_marks || '',
                            total: existing?.marks_obtained || '',
                            status: existing?.status || 'Completed'
                          });
                        }}
                        className="ml-2 px-2.5 py-1 text-[11px] bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg cursor-pointer transition-transform hover:scale-105 active:scale-95"
                      >
                        Record Marks
                      </button>
                    </div>
                  ) : (
                    <div className="bg-emerald-500/15 border border-emerald-500/40 rounded-xl px-3.5 py-2 text-xs text-emerald-300">
                      🌴 Revision / Self-Study Day (No DTS Scheduled Today)
                    </div>
                  )}

                  {tomorrowTest && (
                    <div className="bg-cyan-500/10 border border-cyan-500/40 rounded-xl px-4 py-2 flex items-center gap-2.5">
                      <Sparkles className="w-4 h-4 text-cyan-400" />
                      <div>
                        <span className="text-[10px] uppercase font-bold text-cyan-400 tracking-wider block">🎯 Tomorrow's Test</span>
                        <span className="text-xs font-bold font-mono text-slate-200">{tomorrowTest.test} ({tomorrowTest.date})</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Filter pills & search */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {['All', 'Phase 1', 'Phase 2'].map(p => (
                  <button
                    key={p}
                    onClick={() => setSchedulePhase(p)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      schedulePhase === p 
                        ? 'bg-cyan-500 text-black shadow-md' 
                        : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                    }`}
                  >
                    {p === 'All' ? `All Tests (${schedule.length})` : p === 'Phase 1' ? 'Phase 1: Chapter-Wise' : 'Phase 2: Full Syllabus'}
                  </button>
                ))}
              </div>

              {/* Search schedule */}
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-500" />
                <input
                  type="text"
                  value={scheduleSearch}
                  onChange={(e) => setScheduleSearch(e.target.value)}
                  placeholder="Search chapter or topic in syllabus..."
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            {/* Schedule Table */}
            <div className="bg-slate-900/70 border border-slate-800 rounded-2xl overflow-hidden backdrop-blur-sm shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/80 text-slate-400 font-semibold border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-4 w-28">Date & Day</th>
                      <th className="py-3 px-3 w-24">Test Code</th>
                      <th className="py-3 px-4 text-sky-300">⚛️ Physics Syllabus</th>
                      <th className="py-3 px-4 text-emerald-300">🧪 Chemistry Syllabus</th>
                      <th className="py-3 px-4 text-purple-300">📐 Mathematics Syllabus</th>
                      <th className="py-3 px-4 text-center w-28">Status</th>
                      <th className="py-3 px-4 text-right w-28">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {filteredSchedule.map((s) => {
                      const isToday = s.status === 'today';
                      const isTomorrow = s.status === 'tomorrow';
                      const isCompleted = s.status === 'completed';
                      const isUnattempted = s.status === 'unattempted';

                      let rowClass = "hover:bg-slate-800/40 transition-colors";
                      if (isToday) rowClass = "bg-amber-500/10 hover:bg-amber-500/15 border-l-4 border-amber-400";
                      else if (isTomorrow) rowClass = "bg-cyan-500/5 hover:bg-cyan-500/10 border-l-4 border-cyan-400";

                      return (
                        <tr key={s.id} className={rowClass}>
                          <td className="py-3 px-4">
                            <span className="font-semibold text-slate-200 block">{s.date}</span>
                            <span className="text-[10px] text-slate-500">{s.day}</span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-1.5">
                              <span className={`font-mono font-bold text-xs ${isToday ? 'text-amber-300' : isTomorrow ? 'text-cyan-300' : 'text-slate-200'}`}>
                                {s.test}
                              </span>
                              {isRptOrRbt(s) ? (
                                <span className="px-1.5 py-0.2 rounded text-[9px] bg-purple-950/90 text-purple-300 border border-purple-800/80 font-bold font-mono">
                                  300 M
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.2 rounded text-[9px] bg-cyan-950/80 text-cyan-400 border border-cyan-800/60 font-mono">
                                  180 M
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-300 leading-relaxed">
                            {s.physics}
                          </td>
                          <td className="py-3 px-4 text-slate-300 leading-relaxed">
                            {s.chemistry}
                          </td>
                          <td className="py-3 px-4 text-slate-300 leading-relaxed">
                            {s.maths}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {isToday ? (
                              <span className="px-2.5 py-1 rounded-full bg-amber-500 text-black font-extrabold text-[10px] uppercase shadow-sm animate-pulse">
                                ⚡ Today
                              </span>
                            ) : isTomorrow ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 font-bold text-[10px] uppercase">
                                🎯 Tomorrow
                              </span>
                            ) : isCompleted ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-semibold text-[10px]">
                                ✔️ Attempted
                              </span>
                            ) : isUnattempted ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-400 font-semibold text-[10px]">
                                ⚪ Missed
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[10px]">
                                ⏳ Scheduled
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-sans">
                            <button
                              onClick={() => {
                                const existing = tests.find(t => t.id === s.id);
                                setEditingTest(existing || {
                                  id: s.id,
                                  title: s.test,
                                  date: s.date,
                                  max_marks: getTestMaxMarks(s),
                                  total_questions: isRptOrRbt(s) ? 75 : 45,
                                  marks_obtained: 0,
                                  status: isCompleted ? 'Completed' : 'Absent'
                                });
                                setEditForm({
                                  physics: existing?.physics_marks || '',
                                  chemistry: existing?.chemistry_marks || '',
                                  maths: existing?.maths_marks || '',
                                  total: existing?.marks_obtained || '',
                                  status: existing?.status || (isCompleted ? 'Completed' : 'Absent')
                                });
                              }}
                              className="px-2.5 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 text-cyan-300 rounded-lg border border-slate-700 inline-flex items-center gap-1 cursor-pointer transition-colors"
                              title="Enter or Edit Exact Subject Marks"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>{isCompleted ? 'Edit Marks' : 'Enter Marks'}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        ) : activeTab === 'resources' ? (
          /* ================= TAB 4: CHALLENGES & STUDY VAULT ================= */
          <div className="space-y-6">
            
            {/* Header banner */}
            <div className="bg-gradient-to-r from-purple-950/40 via-slate-900/60 to-cyan-950/40 border border-purple-800/40 rounded-2xl p-5 backdrop-blur-sm shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-5 h-5 text-purple-400" />
                    <h2 className="text-base font-bold text-white tracking-wide">
                      JEE 2027 Challenge Library & Study Vault
                    </h2>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40">
                      Auto Page-Resume Enabled 🔖
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
                    28 Preloaded Physics Challenges & HCV Selected Problems from your local drive. Upload and organize your Chemistry and Mathematics DPPs, notes, and problem sets. The reader remembers exactly which page you left off!
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => setShowUploadModal(true)}
                    className="px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs rounded-xl flex items-center gap-2 cursor-pointer transition-all shadow-lg shadow-purple-600/25 border border-purple-400/30"
                  >
                    <UploadCloud className="w-4 h-4" />
                    <span>Upload New PDF</span>
                  </button>
                </div>
              </div>

              {/* Subject Switcher Pills */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-5 pt-4 border-t border-slate-800/80">
                {[
                  {
                    id: 'Physics',
                    label: 'Physics Challenges',
                    icon: Atom,
                    count: resources.filter(r => r.subject === 'Physics').length,
                    activeBg: 'bg-sky-500/15 border-sky-500/60 text-sky-300 shadow-sky-500/10'
                  },
                  {
                    id: 'Chemistry',
                    label: 'Chemistry Vault',
                    icon: FlaskConical,
                    count: resources.filter(r => r.subject === 'Chemistry').length,
                    activeBg: 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300 shadow-emerald-500/10'
                  },
                  {
                    id: 'Mathematics',
                    label: 'Maths Vault',
                    icon: Calculator,
                    count: resources.filter(r => r.subject === 'Mathematics').length,
                    activeBg: 'bg-purple-500/15 border-purple-500/60 text-purple-300 shadow-purple-500/10'
                  },
                  {
                    id: 'All',
                    label: 'All Documents',
                    icon: Layers,
                    count: resources.length,
                    activeBg: 'bg-slate-700/40 border-slate-500 text-white shadow-slate-500/10'
                  }
                ].map(sub => {
                  const Icon = sub.icon;
                  const isSelected = resourceSubject === sub.id;
                  return (
                    <button
                      key={sub.id}
                      onClick={() => {
                        setResourceSubject(sub.id);
                        setResourceCategory('All');
                      }}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                        isSelected 
                          ? `${sub.activeBg} border shadow-lg` 
                          : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4" />
                        <div>
                          <div className="text-xs font-bold leading-tight">{sub.label}</div>
                          <div className="text-[10px] opacity-70">{sub.count} documents</div>
                        </div>
                      </div>
                      <span className="text-xs font-mono font-bold opacity-80">
                        {sub.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/40 border border-slate-800/80 p-3 rounded-xl">
              {(() => {
                // Get existing categories for the current active subject
                const currentSubjectResources = resources.filter(r => resourceSubject === 'All' || r.subject === resourceSubject);
                const existingCats = Array.from(new Set(currentSubjectResources.map(r => r.category).filter(Boolean)));
                
                // Subject preset categories (only if a specific subject is selected)
                const presetCats = resourceSubject !== 'All' ? (SUBJECT_CATEGORIES[resourceSubject] || []) : [];
                
                // Combine existing with presets, ensuring existing come first
                const displayCats = ['All', ...Array.from(new Set([...existingCats, ...presetCats]))];

                return (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-slate-400 font-semibold mr-1 flex items-center gap-1">
                      <Filter className="w-3.5 h-3.5" /> Category:
                    </span>
                    {displayCats.map(cat => (
                      <button
                        key={cat}
                        onClick={() => setResourceCategory(cat)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-all cursor-pointer ${
                          resourceCategory === cat
                            ? 'bg-purple-500/20 text-purple-300 border-purple-500/50 shadow-sm'
                            : 'bg-slate-950/60 text-slate-400 border-slate-800/80 hover:text-slate-200'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                );
              })()}

              <div className="relative min-w-[220px]">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search PDFs, topics, PYQs..."
                  value={resourceSearch}
                  onChange={(e) => setResourceSearch(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-purple-500 transition-colors"
                />
              </div>
            </div>

            {/* PDF Cards Grid */}
            {(() => {
              const filtered = resources.filter(r => {
                if (resourceSubject !== 'All' && r.subject !== resourceSubject) return false;
                if (resourceCategory !== 'All' && r.category !== resourceCategory) return false;
                if (resourceSearch.trim()) {
                  const q = resourceSearch.toLowerCase();
                  const matchT = (r.title || '').toLowerCase().includes(q);
                  const matchC = (r.category || '').toLowerCase().includes(q);
                  const matchF = (r.filename || '').toLowerCase().includes(q);
                  if (!matchT && !matchC && !matchF) return false;
                }
                return true;
              });

              if (filtered.length === 0) {
                return (
                  <div className="bg-slate-900/40 border border-dashed border-slate-800 rounded-2xl p-12 text-center space-y-4">
                    <div className="w-14 h-14 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center mx-auto text-purple-400">
                      <FileText className="w-7 h-7" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white">No documents found in {resourceSubject}</h3>
                      <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                        {resourceSubject === 'Chemistry' || resourceSubject === 'Mathematics'
                          ? `Ready for your ${resourceSubject} materials! Upload DPPS, lecture modules, and challenge problem sets directly.`
                          : 'Try adjusting your search or category filters.'}
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setUploadSubject(resourceSubject === 'All' ? 'Physics' : resourceSubject);
                        setShowUploadModal(true);
                      }}
                      className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs rounded-xl inline-flex items-center gap-2 cursor-pointer transition-all shadow-lg shadow-purple-600/20"
                    >
                      <UploadCloud className="w-4 h-4" />
                      <span>Upload {resourceSubject === 'All' ? '' : resourceSubject} PDF</span>
                    </button>
                  </div>
                );
              }

              return (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filtered.map(res => {
                    const isPhysics = res.subject === 'Physics';
                    const isChem = res.subject === 'Chemistry';
                    const lastPage = res.last_page || 1;
                    const totalP = res.total_pages || 1;
                    const pctRead = totalP > 1 ? Math.min(100, Math.round((lastPage / totalP) * 100)) : 0;

                    return (
                      <div
                        key={res.id}
                        className="bg-slate-900/60 border border-slate-800 hover:border-purple-500/40 rounded-2xl p-4 flex flex-col justify-between transition-all duration-200 group hover:shadow-xl hover:shadow-purple-950/20 backdrop-blur-sm"
                      >
                        <div className="space-y-3">
                          {/* Card top tags */}
                          <div className="flex items-center justify-between gap-2">
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold font-mono border ${
                              isPhysics 
                                ? 'bg-sky-500/10 text-sky-400 border-sky-500/30' 
                                : isChem 
                                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' 
                                : 'bg-purple-500/10 text-purple-400 border-purple-500/30'
                            }`}>
                              {isPhysics ? '⚛️ Physics' : isChem ? '🧪 Chemistry' : '📐 Mathematics'}
                            </span>

                            <button
                              onClick={() => handleStartEditResource(res)}
                              className="text-[10px] font-medium text-slate-300 hover:text-cyan-300 bg-slate-950/80 hover:bg-slate-900 px-2 py-0.5 rounded-lg border border-slate-800 hover:border-cyan-500/40 flex items-center gap-1 cursor-pointer transition-all"
                              title="Click to edit category"
                            >
                              <span>{res.category || 'Study Material'}</span>
                              <Edit2 className="w-2.5 h-2.5 text-slate-500 hover:text-cyan-400" />
                            </button>
                          </div>

                          {/* Title */}
                          <div className="flex items-start gap-2.5">
                            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20 flex-shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                              <FileText className="w-4 h-4" />
                            </div>
                            <h4 
                              onClick={() => handleOpenPdf(res)}
                              className="text-xs font-bold text-white hover:text-purple-300 cursor-pointer line-clamp-2 leading-snug transition-colors"
                              title={res.title}
                            >
                              {res.title}
                            </h4>
                          </div>

                          {/* Progress bar if started */}
                          {lastPage > 1 && (
                            <div className="space-y-1 pt-1">
                              <div className="flex items-center justify-between text-[10px] text-slate-400">
                                <span className="text-cyan-400 font-mono flex items-center gap-1 font-semibold">
                                  <Bookmark className="w-3 h-3 text-cyan-400 fill-cyan-400" />
                                  Resumes at Page {lastPage}
                                </span>
                                <span className="font-mono text-slate-500">{pctRead}% done</span>
                              </div>
                              <div className="w-full bg-slate-950 h-1.5 rounded-full overflow-hidden border border-slate-800">
                                <div 
                                  className="h-full bg-gradient-to-r from-cyan-500 to-purple-500 rounded-full" 
                                  style={{ width: `${pctRead}%` }}
                                />
                              </div>
                            </div>
                          )}

                          {/* Meta: pages & size */}
                          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800/60 font-mono">
                            <span>{res.total_pages ? `${res.total_pages} Pages` : 'Document'}</span>
                            <span>{res.file_size_mb ? `${res.file_size_mb} MB` : ''}</span>
                          </div>
                        </div>

                        {/* Action buttons */}
                        <div className="flex items-center gap-2 pt-4 mt-3 border-t border-slate-800/60">
                          <button
                            onClick={() => handleOpenPdf(res)}
                            className="flex-1 py-1.5 px-3 bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-md shadow-purple-600/20"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>{lastPage > 1 ? `Resume (p.${lastPage})` : 'Open & Read'}</span>
                          </button>

                          <button
                            onClick={() => handleStartEditResource(res)}
                            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-cyan-400 rounded-xl border border-slate-700 cursor-pointer transition-colors"
                            title="Edit Category & Details"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          <a
                            href={`/api/resources/${res.id}/file#page=${lastPage}`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl border border-slate-700 cursor-pointer transition-colors"
                            title="Open in new browser tab"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>

                          <button
                            onClick={() => handleDeleteResource(res.id)}
                            className="p-1.5 bg-slate-950 hover:bg-rose-950/40 text-slate-500 hover:text-rose-400 rounded-xl border border-slate-800 hover:border-rose-800/60 cursor-pointer transition-colors"
                            title="Remove from vault"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

          </div>
        ) : activeTab === 'snaps' ? (
          /* ================= TAB 5: CHAPTER-WISE QUESTION SCREENSHOT VAULT ================= */
          (() => {
            const subjectChapters = JEE_CHAPTERS[snapSubject] || [];
            const subjectSnaps = chapterSnaps.filter(s => s.subject === snapSubject);
            const chapterCountMap = {};
            subjectSnaps.forEach(s => {
              chapterCountMap[s.chapter] = (chapterCountMap[s.chapter] || 0) + 1;
            });

            const filteredChapters = subjectChapters.filter(ch => {
              if (!snapChapterSearch.trim()) return true;
              const q = snapChapterSearch.toLowerCase();
              return ch.name.toLowerCase().includes(q) || ch.unit.toLowerCase().includes(q);
            });

            const visibleSnaps = subjectSnaps.filter(s => {
              if (snapChapter !== 'ALL' && s.chapter !== snapChapter) return false;
              if (snapFilterStatus === 'Revised' && !s.revised) return false;
              if (snapFilterStatus === 'To Revise' && s.revised) return false;
              if (['Important', 'Doubt', 'Formula', 'PYQ', 'Revision'].includes(snapFilterStatus) && s.tag !== snapFilterStatus) return false;
              if (snapSearch.trim()) {
                const q = snapSearch.toLowerCase();
                if (!(s.title || '').toLowerCase().includes(q) && !(s.note || '').toLowerCase().includes(q) && !(s.chapter || '').toLowerCase().includes(q)) {
                  return false;
                }
              }
              return true;
            });

            const activeChapterDisplay = snapChapter === 'ALL' ? `All ${snapSubject} Chapters` : snapChapter;

            return (
              <div className="space-y-5">
                {/* Header Banner */}
                <div className="bg-gradient-to-r from-emerald-950/40 via-slate-900/70 to-cyan-950/40 border border-emerald-500/30 rounded-2xl p-5 backdrop-blur-sm shadow-xl flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center">
                      <Camera className="w-5 h-5 text-emerald-400" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-white flex items-center gap-2">
                        Chapter-Wise Question Screenshot Vault
                        <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-full">
                          Ctrl + V Ready
                        </span>
                      </h2>
                      <p className="text-xs text-slate-400">
                        Pick any JEE Physics, Chemistry or Maths chapter, press <kbd className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-[10px] text-cyan-300 font-mono">Ctrl + V</kbd> to save screenshots directly, and flip through previews before tests.
                      </p>
                    </div>
                  </div>

                  {/* Subject Switcher Pills */}
                  <div className="flex items-center gap-2 bg-slate-950/70 p-1 rounded-xl border border-slate-800">
                    {(['Physics', 'Chemistry', 'Mathematics']).map(sub => {
                      const cnt = chapterSnaps.filter(s => s.subject === sub).length;
                      const isSel = snapSubject === sub;
                      const activeStyle = sub === 'Physics'
                        ? 'bg-sky-500/20 text-sky-300 border-sky-500/50'
                        : sub === 'Chemistry'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                          : 'bg-purple-500/20 text-purple-300 border-purple-500/50';
                      return (
                        <button
                          key={sub}
                          onClick={() => {
                            setSnapSubject(sub);
                            setSnapChapter(JEE_CHAPTERS[sub]?.[0]?.name || 'ALL');
                            setSnapChapterSearch('');
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border cursor-pointer transition-all ${
                            isSel ? activeStyle : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-800/60'
                          }`}
                        >
                          {sub === 'Physics' && <Atom className="w-3.5 h-3.5" />}
                          {sub === 'Chemistry' && <FlaskConical className="w-3.5 h-3.5" />}
                          {sub === 'Mathematics' && <Calculator className="w-3.5 h-3.5" />}
                          <span>{sub}</span>
                          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-900/80 font-mono">{cnt}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2-Column Chapter Sidebar + Screenshot Workspace */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">

                  {/* LEFT SIDEBAR: JEE SYLLABUS CHAPTERS */}
                  <div className="lg:col-span-4 bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 space-y-3 lg:sticky lg:top-24">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-emerald-400" />
                        <span>{snapSubject} Chapters ({subjectChapters.length})</span>
                      </h3>
                      <span className="text-[10px] text-slate-400 font-mono">{subjectSnaps.length} saved</span>
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={snapChapterSearch}
                        onChange={(e) => setSnapChapterSearch(e.target.value)}
                        placeholder={`Search ${snapSubject} chapter...`}
                        className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white outline-none"
                      />
                    </div>

                    <div className="space-y-1 max-h-[540px] overflow-y-auto pr-1">
                      <button
                        onClick={() => setSnapChapter('ALL')}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between cursor-pointer transition-all border ${
                          snapChapter === 'ALL'
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-bold'
                            : 'bg-slate-950/40 border-transparent text-slate-300 hover:bg-slate-800/60'
                        }`}
                      >
                        <span>All {snapSubject} Chapters</span>
                        <span className="px-1.5 py-0.5 rounded-md bg-slate-900 text-[10px] font-mono text-slate-300">
                          {subjectSnaps.length}
                        </span>
                      </button>

                      {filteredChapters.map((ch, idx) => {
                        const count = chapterCountMap[ch.name] || 0;
                        const isSelected = snapChapter === ch.name;
                        return (
                          <button
                            key={ch.name}
                            onClick={() => setSnapChapter(ch.name)}
                            className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 cursor-pointer transition-all border ${
                              isSelected
                                ? 'bg-cyan-500/15 border-cyan-500/50 text-white font-semibold shadow-sm shadow-cyan-500/10'
                                : 'bg-slate-950/30 border-slate-800/40 text-slate-300 hover:bg-slate-800/60 hover:border-slate-700'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="truncate">{idx + 1}. {ch.name}</div>
                              <div className="text-[10px] text-slate-500 truncate">{ch.unit}</div>
                            </div>
                            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono shrink-0 ${
                              count > 0
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold'
                                : 'bg-slate-900 text-slate-500'
                            }`}>
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* RIGHT WORKSPACE: CTRL+V PASTE DROPZONE + REVISION GALLERY */}
                  <div className="lg:col-span-8 space-y-4">

                    {/* Paste & Upload Dropzone */}
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDraggingSnap(true);
                      }}
                      onDragLeave={() => setIsDraggingSnap(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingSnap(false);
                        const files = Array.from(e.dataTransfer?.files || []).filter(f => f.type.startsWith('image/'));
                        files.forEach(f => handleUploadChapterSnap(f));
                      }}
                      className={`rounded-2xl border-2 border-dashed p-5 transition-all ${
                        isDraggingSnap
                          ? 'border-emerald-400 bg-emerald-950/30 scale-[1.01]'
                          : 'border-slate-700/80 bg-slate-900/50 hover:border-emerald-500/50'
                      }`}
                    >
                      <input
                        type="file"
                        ref={snapFileInputRef}
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          const files = Array.from(e.target.files || []);
                          files.forEach(f => handleUploadChapterSnap(f));
                          e.target.value = '';
                        }}
                      />

                      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                        <div>
                          <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-400 block">
                            Active Chapter Folder
                          </span>
                          <h3 className="text-sm font-bold text-white">
                            {snapSubject} → <span className="text-cyan-300">{snapChapter === 'ALL' ? (JEE_CHAPTERS[snapSubject]?.[0]?.name || 'General') : snapChapter}</span>
                          </h3>
                        </div>

                        <button
                          type="button"
                          onClick={() => snapFileInputRef.current?.click()}
                          disabled={isUploadingSnap}
                          className="px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-black flex items-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-500/20 disabled:opacity-60"
                        >
                          {isUploadingSnap ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                          <span>{isUploadingSnap ? 'Uploading...' : 'Select Image(s)'}</span>
                        </button>
                      </div>

                      {/* Optional Quick Title, Note & Tag before pasting */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 mb-3">
                        <input
                          type="text"
                          value={snapDraftTitle}
                          onChange={(e) => setSnapDraftTitle(e.target.value)}
                          placeholder="Optional Q title (e.g. Irodov Q42 / JEE Adv PYQ)"
                          className="sm:col-span-5 bg-slate-950 border border-slate-800 focus:border-cyan-500 rounded-xl px-3 py-1.5 text-xs text-white outline-none"
                        />
                        <input
                          type="text"
                          value={snapDraftNote}
                          onChange={(e) => setSnapDraftNote(e.target.value)}
                          placeholder="Optional trick / mistake hint..."
                          className="sm:col-span-4 bg-slate-950 border border-slate-800 focus:border-cyan-500 rounded-xl px-3 py-1.5 text-xs text-white outline-none"
                        />
                        <select
                          value={snapDraftTag}
                          onChange={(e) => setSnapDraftTag(e.target.value)}
                          className="sm:col-span-3 bg-slate-950 border border-slate-800 focus:border-cyan-500 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 outline-none"
                        >
                          <option value="Revision">📌 Revision</option>
                          <option value="Important">⭐ Important</option>
                          <option value="Doubt">❓ Doubt</option>
                          <option value="PYQ">🎯 PYQ</option>
                          <option value="Formula">📐 Formula</option>
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800/80 text-xs text-slate-300">
                        <div className="flex items-center gap-2">
                          <Zap className="w-4 h-4 text-amber-400 shrink-0" />
                          <span>
                            Take a screenshot (<code className="text-cyan-300 font-mono">Win+Shift+S</code>) and just press{' '}
                            <kbd className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-[11px] font-mono text-emerald-300">Ctrl + V</kbd> anywhere here!
                          </span>
                        </div>
                        {snapPasteToast && (
                          <span className="text-[11px] text-emerald-300 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> {snapPasteToast}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Gallery Filters */}
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/50 border border-slate-800/80 rounded-2xl p-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {['All', 'To Revise', 'Revised', 'Important', 'Doubt', 'PYQ', 'Formula'].map(f => (
                          <button
                            key={f}
                            onClick={() => setSnapFilterStatus(f)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-all ${
                              snapFilterStatus === f
                                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                                : 'text-slate-400 hover:text-white bg-slate-950/60 border border-slate-800'
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>

                      <div className="relative min-w-[180px] flex-1 sm:flex-initial">
                        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={snapSearch}
                          onChange={(e) => setSnapSearch(e.target.value)}
                          placeholder="Search notes..."
                          className="w-full bg-slate-950 border border-slate-800 focus:border-cyan-500 rounded-lg pl-8 pr-3 py-1 text-xs text-white outline-none"
                        />
                      </div>
                    </div>

                    {/* Screenshots Preview Grid */}
                    {visibleSnaps.length === 0 ? (
                      <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-10 text-center space-y-2">
                        <ImageIcon className="w-10 h-10 text-slate-600 mx-auto" />
                        <h4 className="text-sm font-bold text-slate-200">
                          No screenshots in {activeChapterDisplay} yet
                        </h4>
                        <p className="text-xs text-slate-400 max-w-md mx-auto">
                          Press <kbd className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-[11px] font-mono text-emerald-300">Ctrl + V</kbd> to paste your first question screenshot, or drag & drop images above!
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {visibleSnaps.map((snap, idx) => (
                          <div
                            key={snap.id}
                            className={`group bg-slate-900/70 border rounded-2xl overflow-hidden shadow-lg transition-all flex flex-col ${
                              snap.revised
                                ? 'border-emerald-500/30'
                                : 'border-slate-800 hover:border-cyan-500/50'
                            }`}
                          >
                            {/* Clickable Image Preview */}
                            <div
                              onClick={() => openSnapPreview(snap)}
                              className="relative bg-slate-950 h-56 flex items-center justify-center overflow-hidden cursor-zoom-in border-b border-slate-800/80"
                            >
                              <img
                                src={snap.image_url}
                                alt={snap.title || snap.chapter}
                                className="w-full h-full object-contain p-1.5 group-hover:scale-[1.02] transition-transform duration-200"
                              />
                              <div className="absolute top-2 left-2 flex items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-black/75 text-cyan-300 border border-cyan-500/30">
                                  #{idx + 1}
                                </span>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/75 text-amber-300 border border-amber-500/30">
                                  {snap.tag || 'Revision'}
                                </span>
                              </div>
                              <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                <span className="px-2 py-1 rounded-lg bg-black/80 text-white text-[10px] flex items-center gap-1 border border-slate-700">
                                  <Maximize2 className="w-3 h-3 text-cyan-400" /> Preview
                                </span>
                              </div>
                            </div>

                            {/* Card Footer Info & Quick Revision Controls */}
                            <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                              <div>
                                <div className="flex items-start justify-between gap-2">
                                  <h4
                                    onClick={() => openSnapPreview(snap)}
                                    className="text-xs font-bold text-white line-clamp-1 cursor-pointer hover:text-cyan-300"
                                  >
                                    {snap.title || `${snap.chapter} Question`}
                                  </h4>
                                  <span className="text-[10px] text-slate-500 font-mono shrink-0">
                                    {snap.created_at ? new Date(snap.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : ''}
                                  </span>
                                </div>
                                {snapChapter === 'ALL' && (
                                  <span className="text-[10px] text-emerald-400 font-medium block mt-0.5 truncate">
                                    {snap.chapter}
                                  </span>
                                )}
                                {snap.note && (
                                  <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{snap.note}</p>
                                )}
                              </div>

                              <div className="flex items-center justify-between pt-2 border-t border-slate-800/70 gap-2">
                                <button
                                  onClick={() => handleUpdateChapterSnap(snap.id, { revised: snap.revised ? 0 : 1 })}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer border transition-colors ${
                                    snap.revised
                                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white hover:border-slate-700'
                                  }`}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>{snap.revised ? 'Revised' : 'Mark Revised'}</span>
                                </button>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    onClick={() => openSnapPreview(snap)}
                                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>View</span>
                                  </button>
                                  <button
                                    onClick={() => handleDeleteChapterSnap(snap.id)}
                                    className="p-1.5 rounded-lg bg-slate-950 hover:bg-rose-950/50 text-slate-500 hover:text-rose-400 border border-slate-800 cursor-pointer"
                                    title="Delete screenshot"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()
        ) : activeTab === 'admin' && currentStudentId === 'CON668' ? (
          /* ================= TAB 5: RAJAN ADMIN VAULT (ONLY CON668) ================= */
          <div className="space-y-6">
            {/* Admin Header */}
            <div className="bg-gradient-to-r from-amber-950/40 via-slate-900/70 to-rose-950/30 border border-amber-500/30 rounded-2xl p-5 backdrop-blur-sm shadow-xl flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center">
                    <Shield className="w-5 h-5 text-amber-400" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-white flex items-center gap-2">
                      Rajan Admin Control Vault
                      <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded-full">
                        CON668 ONLY
                      </span>
                    </h2>
                    <p className="text-xs text-slate-400">
                      View all student accounts, security PINs, test counts, and manage cloud backups. Hidden from all friend accounts.
                    </p>
                  </div>
                </div>
              </div>

              {adminVerifiedPin && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setShowAllAdminPins(prev => !prev)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 flex items-center gap-1.5 cursor-pointer"
                  >
                    {showAllAdminPins ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{showAllAdminPins ? 'Hide All PINs' : 'Reveal All PINs'}</span>
                  </button>
                  <button
                    onClick={() => loadAdminStudents(adminVerifiedPin)}
                    disabled={isAdminLoading}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/40 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isAdminLoading ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>
              )}
            </div>

            {!adminVerifiedPin ? (
              /* Admin PIN Verification Gate */
              <div className="max-w-md mx-auto bg-slate-900/70 border border-amber-500/30 rounded-2xl p-6 shadow-2xl space-y-4 text-center">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                  <Key className="w-6 h-6 text-amber-400" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Verify Rajan's Admin PIN</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Enter your primary admin PIN (`CON668`) to unlock student passwords & admin controls.
                  </p>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadAdminStudents(adminPinInput);
                  }}
                  className="space-y-3"
                >
                  <input
                    type="password"
                    maxLength={8}
                    autoFocus
                    value={adminPinInput}
                    onChange={(e) => {
                      setAdminPinInput(e.target.value);
                      setAdminError('');
                    }}
                    placeholder="••••"
                    className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl px-4 py-2.5 text-center text-xl tracking-[0.4em] font-mono text-white outline-none"
                  />

                  {adminError && (
                    <div className="p-2 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-xs flex items-center justify-center gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{adminError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isAdminLoading}
                    className="w-full py-2.5 rounded-xl font-bold text-xs bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-black flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-amber-500/20 disabled:opacity-60"
                  >
                    {isAdminLoading ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Verifying...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>Unlock Admin Vault</span>
                      </>
                    )}
                  </button>
                </form>
              </div>
            ) : (
              <>
                {/* Admin Summary Stats */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4">
                    <span className="text-[11px] text-slate-400 block">Registered Profiles</span>
                    <span className="text-2xl font-bold font-mono text-white mt-1 block">{adminStudents.length}</span>
                  </div>
                  <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4">
                    <span className="text-[11px] text-slate-400 block">Total Attempted Tests (All Users)</span>
                    <span className="text-2xl font-bold font-mono text-cyan-400 mt-1 block">
                      {adminStudents.reduce((acc, s) => acc + (s.completed_tests || 0), 0)}
                    </span>
                  </div>
                  <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4">
                    <span className="text-[11px] text-slate-400 block">Cloud Backup</span>
                    <span className={`text-sm font-bold mt-1.5 block ${adminCloudStatus?.cloud_configured ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {adminCloudStatus?.cloud_configured
                        ? `Active (${adminCloudStatus.cloud_name || 'Cloudinary'})`
                        : 'Not Configured'}
                    </span>
                  </div>
                </div>

                {/* All Students & Passwords List */}
                <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl overflow-hidden shadow-xl">
                  <div className="p-4 border-b border-slate-800 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Key className="w-4 h-4 text-amber-400" />
                      <span>All Student Accounts & Security PINs</span>
                    </h3>
                    <span className="text-[11px] text-slate-400">
                      Click eye icon to reveal or edit any user&apos;s PIN
                    </span>
                  </div>

                  <div className="divide-y divide-slate-800/80">
                    {adminStudents.map((stu) => {
                      const isPinVisible = showAllAdminPins || !!revealedPinsMap[stu.id];
                      const isEditingThis = editingStudentPinId === stu.id;
                      return (
                        <div key={stu.id} className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-800/30 transition-colors">
                          {/* Student Info */}
                          <div className="flex items-center gap-3 min-w-[220px]">
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm ${
                              stu.is_primary
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                            }`}>
                              {stu.name?.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-bold text-white">{stu.name}</span>
                                {stu.is_primary ? (
                                  <span className="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded font-mono font-bold">ADMIN</span>
                                ) : (
                                  <span className="text-[9px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded font-mono">FRIEND</span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                                ID: <span className="text-cyan-300">{stu.id}</span> • {stu.institute || 'Concept Suratgarh'}
                              </div>
                            </div>
                          </div>

                          {/* Activity Summary */}
                          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
                            <span className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300">
                              Tests: <strong className="text-cyan-400">{stu.completed_tests}</strong>
                            </span>
                            <span className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300">
                              Avg: <strong className="text-emerald-400">{stu.avg_marks}</strong>
                            </span>
                            <span className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300">
                              ToDos: <strong className="text-purple-400">{stu.todos_count}</strong>
                            </span>
                            <span className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300">
                              Study: <strong className="text-amber-400">{stu.study_hours}h</strong>
                            </span>
                          </div>

                          {/* Password / PIN Box & Controls */}
                          <div className="flex items-center gap-2">
                            {isEditingThis ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  maxLength={8}
                                  autoFocus
                                  value={editingStudentNewPin}
                                  onChange={(e) => setEditingStudentNewPin(e.target.value)}
                                  placeholder="New PIN"
                                  className="w-24 bg-slate-950 border border-amber-400 rounded-lg px-2 py-1 text-xs font-mono text-white outline-none"
                                />
                                <button
                                  onClick={() => handleAdminResetStudentPin(stu.id)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  onClick={() => {
                                    setEditingStudentPinId(null);
                                    setEditingStudentNewPin('');
                                  }}
                                  className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <>
                                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-amber-500/30 font-mono text-xs">
                                  <Key className="w-3.5 h-3.5 text-amber-400" />
                                  <span className="text-slate-400">PIN:</span>
                                  <span className="font-bold text-amber-300 tracking-wider min-w-[44px] text-center">
                                    {isPinVisible ? stu.pin : '••••'}
                                  </span>
                                </div>

                                <button
                                  onClick={() => setRevealedPinsMap(prev => ({ ...prev, [stu.id]: !prev[stu.id] }))}
                                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-amber-300 border border-slate-700 cursor-pointer"
                                  title={isPinVisible ? 'Hide PIN' : 'Show PIN'}
                                >
                                  {isPinVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>

                                <button
                                  onClick={() => {
                                    navigator.clipboard?.writeText(String(stu.pin));
                                    setCopiedPinId(stu.id);
                                    setTimeout(() => setCopiedPinId(null), 1500);
                                  }}
                                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-cyan-300 border border-slate-700 cursor-pointer"
                                  title="Copy PIN"
                                >
                                  {copiedPinId === stu.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                                </button>

                                <button
                                  onClick={() => {
                                    setEditingStudentPinId(stu.id);
                                    setEditingStudentNewPin(String(stu.pin));
                                  }}
                                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 cursor-pointer"
                                  title="Reset / Change PIN"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>

                                {!stu.is_primary && (
                                  <button
                                    onClick={() => handleAdminDeleteStudent(stu.id, stu.name)}
                                    className="p-2 rounded-xl bg-slate-950 hover:bg-rose-950/50 text-slate-500 hover:text-rose-400 border border-slate-800 hover:border-rose-700/60 cursor-pointer"
                                    title="Delete Friend Profile"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        ) : null}
      </main>

      {/* MODAL 1: EDIT EXACT MARKS */}
      {editingTest && (() => {
        const isRpt = isRptOrRbt(editingTest);
        const maxMarks = getTestMaxMarks(editingTest);
        const subjectMax = isRpt ? 100 : 60;
        return (
          <div 
            onClick={() => setEditingTest(null)}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-6"
          >
            <div 
              onClick={(e) => e.stopPropagation()} 
              className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-md w-full relative shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-cyan-400" />
                  <h3 className="text-sm font-bold text-white">
                    Verify Exact Marks: {editingTest.title || editingTest.test}
                  </h3>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                    isRpt ? 'bg-purple-950 text-purple-300 border border-purple-800' : 'bg-cyan-950 text-cyan-300 border border-cyan-800'
                  }`}>
                    {maxMarks} M ({isRpt ? 'RPT / RBT' : 'DTS'})
                  </span>
                </div>
                <button 
                  onClick={() => setEditingTest(null)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              <p className="text-xs text-slate-400">
                Enter your exact subject-wise scores from your test scorecard to keep your analytics 100% accurate:
              </p>

              <div className="space-y-3 font-mono text-xs">
                <div>
                  <label className="text-slate-300 font-sans font-bold block mb-1.5">Test Attendance & Status:</label>
                  <div className="grid grid-cols-3 gap-2 font-sans">
                    {['Completed', 'Absent', 'Unattempted'].map(st => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          const isAbs = st === 'Absent' || st === 'Unattempted';
                          setEditForm({
                            ...editForm,
                            status: st,
                            ...(isAbs ? { physics: '0', chemistry: '0', maths: '0', total: '0' } : {})
                          });
                        }}
                        className={`py-1.5 px-2 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                          (editForm.status || 'Completed') === st 
                            ? st === 'Completed' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500 shadow-sm' 
                            : st === 'Absent' ? 'bg-rose-500/20 text-rose-300 border-rose-500 shadow-sm' 
                            : 'bg-amber-500/20 text-amber-300 border-amber-500 shadow-sm'
                            : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                        }`}
                      >
                        {st === 'Absent' ? '🔴 Absent' : st === 'Completed' ? '🟢 Present' : '🟡 Unattempted'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Physics */}
                <div>
                  <label className="text-sky-300 font-bold block mb-1">Physics Marks (out of {subjectMax}):</label>
                  <input 
                    type="number" 
                    value={editForm.physics} 
                    onChange={(e) => {
                      const val = e.target.value;
                      const c = parseFloat(editForm.chemistry) || 0;
                      const m = parseFloat(editForm.maths) || 0;
                      const p = parseFloat(val) || 0;
                      const sum = p + c + m;
                      setEditForm(prev => ({
                        ...prev,
                        physics: val,
                        total: (val !== '' || editForm.chemistry !== '' || editForm.maths !== '') ? String(sum) : ''
                      }));
                    }}
                    placeholder="e.g. 40"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-cyan-500" 
                  />
                </div>

                {/* Chemistry */}
                <div>
                  <label className="text-emerald-300 font-bold block mb-1">Chemistry Marks (out of {subjectMax}):</label>
                  <input 
                    type="number" 
                    value={editForm.chemistry} 
                    onChange={(e) => {
                      const val = e.target.value;
                      const p = parseFloat(editForm.physics) || 0;
                      const m = parseFloat(editForm.maths) || 0;
                      const c = parseFloat(val) || 0;
                      const sum = p + c + m;
                      setEditForm(prev => ({
                        ...prev,
                        chemistry: val,
                        total: (editForm.physics !== '' || val !== '' || editForm.maths !== '') ? String(sum) : ''
                      }));
                    }}
                    placeholder="e.g. 42"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-cyan-500" 
                  />
                </div>

                {/* Mathematics */}
                <div>
                  <label className="text-purple-300 font-bold block mb-1">Mathematics Marks (out of {subjectMax}):</label>
                  <input 
                    type="number" 
                    value={editForm.maths} 
                    onChange={(e) => {
                      const val = e.target.value;
                      const p = parseFloat(editForm.physics) || 0;
                      const c = parseFloat(editForm.chemistry) || 0;
                      const m = parseFloat(val) || 0;
                      const sum = p + c + m;
                      setEditForm(prev => ({
                        ...prev,
                        maths: val,
                        total: (editForm.physics !== '' || editForm.chemistry !== '' || val !== '') ? String(sum) : ''
                      }));
                    }}
                    placeholder="e.g. 27"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-cyan-500" 
                  />
                </div>

                {/* Total Marks */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-amber-300 font-bold">Total Marks Obtained (out of {maxMarks}):</label>
                    <span className="text-[10px] text-slate-400 font-sans">
                      Sum: {((parseFloat(editForm.physics) || 0) + (parseFloat(editForm.chemistry) || 0) + (parseFloat(editForm.maths) || 0))} / {maxMarks}
                    </span>
                  </div>
                  <input 
                    type="number" 
                    value={editForm.total} 
                    onChange={(e) => setEditForm({ ...editForm, total: e.target.value })}
                    placeholder="Auto-calculated from subjects above"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-cyan-500 font-bold" 
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button 
                  type="button"
                  onClick={() => setEditingTest(null)}
                  disabled={isSavingMarks}
                  className="px-3 py-1.5 rounded-xl text-xs bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button 
                  type="button"
                  onClick={handleSaveMarks}
                  disabled={isSavingMarks}
                  className={`px-4 py-1.5 rounded-xl text-xs font-bold bg-cyan-500 text-black hover:bg-cyan-400 flex items-center gap-1.5 cursor-pointer shadow-lg shadow-cyan-500/20 transition-all ${
                    isSavingMarks ? 'opacity-70 cursor-wait' : 'active:scale-95'
                  }`}
                >
                  {isSavingMarks ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving Scores...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Accurate Scores</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL 2: 1-CLICK EXTRACTOR & TEACHMINT LOGIN */}
      {showSyncModal && (
        <div 
          onClick={() => setShowSyncModal(false)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-6"
        >
          <div 
            onClick={(e) => e.stopPropagation()} 
            className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-xl w-full relative shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-cyan-500/10 border border-cyan-500/30 rounded-xl text-cyan-400">
                  <RefreshCw className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white tracking-wide">
                    Connect & Sync Teachmint Account
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Pull your personal test results & wrong questions into this analyzer
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setShowSyncModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            {/* Step 1: Open Teachmint & Login */}
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-cyan-500 text-black flex items-center justify-center text-[10px] font-black">1</span>
                  Login to Teachmint
                </span>
                <a
                  href={`https://teachmint.com/student/class/${profile.class_id || '6458707881'}/assessment`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1 bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 rounded-lg text-xs font-semibold hover:bg-cyan-500/30 flex items-center gap-1.5 cursor-pointer transition-all"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Teachmint Portal ↗</span>
                </a>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Log in with your mobile number & OTP. Navigate to any test report (e.g. <strong>DTS - 5 Report</strong>) or the assessment list.
              </p>
            </div>

            {/* Step 2: 1-Click Sync Methods */}
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-3">
              <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-emerald-500 text-black flex items-center justify-center text-[10px] font-black">2</span>
                1-Click Sync to Local Analyzer
              </span>

              {/* Bookmarklet option */}
              <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between gap-3">
                <div className="text-[11px] text-slate-300">
                  <strong>Option A (Drag to Bookmarks Bar):</strong>
                  <div className="text-[10px] text-slate-500">Drag this button to your bookmarks. While on Teachmint, click it to sync!</div>
                </div>
                <a
                  href="javascript:(function(){var s=document.createElement('script');s.src='http://localhost:8000/teachmint_extractor.js?'+Date.now();document.body.appendChild(s);})();"
                  onClick={(e) => {
                    // In case user clicks it instead of dragging
                    alert("Drag this button to your browser Bookmarks Bar! Then open Teachmint and click it from your bookmarks.");
                  }}
                  draggable="true"
                  className="px-3 py-1.5 bg-gradient-to-r from-emerald-500 to-cyan-500 text-black font-extrabold text-[11px] rounded-lg shadow cursor-grab active:cursor-grabbing flex-shrink-0"
                  title="Drag me to your Bookmarks Bar!"
                >
                  ⭐ Sync to Analyzer
                </a>
              </div>

              {/* Console snippet option */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span><strong>Option B (Console F12):</strong> Press F12 on Teachmint & paste:</span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText("fetch('http://localhost:8000/teachmint_extractor.js').then(r=>r.text()).then(eval)");
                      setCopiedSnippet(true);
                      setTimeout(() => setCopiedSnippet(false), 2000);
                    }}
                    className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer font-semibold"
                  >
                    {copiedSnippet ? <Check className="w-3 h-3 text-emerald-400" /> : null}
                    <span>{copiedSnippet ? 'Copied!' : 'Copy Command'}</span>
                  </button>
                </div>
                <div className="bg-black/90 p-2.5 rounded-lg border border-cyan-900/60 font-mono text-[11px] text-cyan-300 select-all overflow-x-auto">
                  fetch('http://localhost:8000/teachmint_extractor.js').then(r=&gt;r.text()).then(eval)
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
              <span className="text-slate-500 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Runs 100% locally on your machine.
              </span>
              <button 
                onClick={() => {
                  setShowSyncModal(false);
                  fetchData();
                }}
                className="px-4 py-1.5 rounded-xl text-xs font-bold bg-cyan-500 text-black hover:bg-cyan-400 cursor-pointer transition-all shadow-md shadow-cyan-500/20"
              >
                Done & Refresh
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: IN-APP PDF VIEWER WITH AUTOMATIC PAGE RESUME */}
      {activePdf && (
        <div 
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col p-2 sm:p-4"
          onClick={() => setActivePdf(null)}
        >
          <div 
            className="bg-slate-900 border border-slate-700 rounded-2xl flex flex-col w-full h-full max-w-7xl mx-auto overflow-hidden shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            {/* Top Navigation Bar */}
            <div className="flex flex-wrap items-center justify-between px-5 py-3 border-b border-slate-800 bg-slate-950/90 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 bg-purple-500/15 border border-purple-500/30 rounded-xl text-purple-400 flex-shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white truncate max-w-md sm:max-w-xl">
                    {activePdf.title}
                  </h3>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span className="text-purple-300 font-medium">{activePdf.subject}</span>
                    <span>•</span>
                    <span>{activePdf.category}</span>
                    <span>•</span>
                    <span className="font-mono text-cyan-400 font-semibold flex items-center gap-1">
                      <Bookmark className="w-3 h-3 fill-cyan-400" />
                      Page {activePdfPage} of {activePdf.total_pages || '?'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Controls: Prev / Next / Jump / Open New Tab / Close */}
              <div className="flex items-center gap-2 flex-wrap">
                {/* Quick Page Jump */}
                <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1">
                  <button
                    onClick={() => handleUpdatePdfPage(activePdf.id, activePdfPage - 1)}
                    disabled={activePdfPage <= 1}
                    className="p-1 text-slate-300 hover:text-white disabled:opacity-30 cursor-pointer"
                    title="Previous Page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  
                  <span className="text-xs text-slate-400 font-mono">Page</span>
                  <input
                    type="number"
                    min="1"
                    max={activePdf.total_pages || 999}
                    value={pageInputVal}
                    onChange={(e) => setPageInputVal(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const val = parseInt(pageInputVal, 10);
                        if (!isNaN(val)) handleUpdatePdfPage(activePdf.id, val);
                      }
                    }}
                    onBlur={() => {
                      const val = parseInt(pageInputVal, 10);
                      if (!isNaN(val)) handleUpdatePdfPage(activePdf.id, val);
                    }}
                    className="w-12 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-center text-xs font-mono font-bold text-cyan-300 outline-none focus:border-cyan-500"
                  />
                  <span className="text-xs text-slate-400 font-mono">/ {activePdf.total_pages || '?'}</span>

                  <button
                    onClick={() => handleUpdatePdfPage(activePdf.id, activePdfPage + 1)}
                    disabled={activePdfPage >= (activePdf.total_pages || 9999)}
                    className="p-1 text-slate-300 hover:text-white disabled:opacity-30 cursor-pointer"
                    title="Next Page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <a
                  href={`/api/resources/${activePdf.id}/file#page=${activePdfPage}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all"
                  title="Open in full browser tab"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="hidden sm:inline">Open in Tab</span>
                </a>

                <button
                  onClick={() => setActivePdf(null)}
                  className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer transition-all"
                  title="Close viewer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* PDF Viewer with Mobile / Browser Fallback */}
            <div className="flex-1 w-full bg-slate-950 relative overflow-hidden flex flex-col">
              <object
                key={`${activePdf.id}-p${activePdfPage}`}
                data={`/api/resources/${activePdf.id}/file#page=${activePdfPage}`}
                type="application/pdf"
                className="w-full h-full flex-1 border-0"
              >
                <iframe
                  src={`/api/resources/${activePdf.id}/file#page=${activePdfPage}`}
                  title={activePdf.title}
                  className="w-full h-full border-0"
                >
                  <div className="flex flex-col items-center justify-center h-full p-8 text-center bg-slate-900/90 text-slate-300">
                    <FileText className="w-14 h-14 text-cyan-400 mb-3" />
                    <h4 className="text-sm font-bold text-white mb-2">{activePdf.title}</h4>
                    <p className="text-xs text-slate-400 mb-4 max-w-sm">
                      Your browser does not support embedded PDF preview on this device. You can open or download it with one tap:
                    </p>
                    <a
                      href={`/api/resources/${activePdf.id}/file`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-5 py-2.5 bg-cyan-500 hover:bg-cyan-400 text-black font-bold rounded-xl text-xs flex items-center gap-2 shadow-lg shadow-cyan-500/25 cursor-pointer"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Open / Download PDF</span>
                    </a>
                  </div>
                </iframe>
              </object>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: UPLOAD NEW PDF MODAL */}
      {showUploadModal && (
        <div 
          onClick={() => setShowUploadModal(false)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-6"
        >
          <div 
            onClick={e => e.stopPropagation()}
            className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-lg w-full relative shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-purple-500/10 border border-purple-500/30 rounded-xl text-purple-400">
                  <UploadCloud className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white tracking-wide">
                    Upload PDF to Study Vault
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Add DPPs, lecture notes, or challenge question sets for any subject
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setShowUploadModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUploadResource} className="space-y-3.5 text-xs">
              <div>
                <label className="text-slate-300 font-bold block mb-1">Target Subject:</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'Physics', label: '⚛️ Physics', border: 'border-sky-500 text-sky-300 bg-sky-500/15' },
                    { id: 'Chemistry', label: '🧪 Chemistry', border: 'border-emerald-500 text-emerald-300 bg-emerald-500/15' },
                    { id: 'Mathematics', label: '📐 Mathematics', border: 'border-purple-500 text-purple-300 bg-purple-500/15' }
                  ].map(sub => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        setUploadSubject(sub.id);
                        const firstPreset = (SUBJECT_CATEGORIES[sub.id] || [])[0] || 'General';
                        setUploadCategory(firstPreset);
                        setIsUploadCustomCategory(false);
                      }}
                      className={`py-2 px-2 rounded-xl font-bold border transition-all cursor-pointer ${
                        uploadSubject === sub.id ? sub.border : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-slate-300 font-bold block mb-1">
                  Category / Tag ({uploadSubject}):
                </label>
                <select
                  value={isUploadCustomCategory ? 'Custom' : uploadCategory}
                  onChange={(e) => {
                    if (e.target.value === 'Custom') {
                      setIsUploadCustomCategory(true);
                      setUploadCategory('Custom');
                    } else {
                      setIsUploadCustomCategory(false);
                      setUploadCategory(e.target.value);
                    }
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-cyan-500"
                >
                  {(SUBJECT_CATEGORIES[uploadSubject] || []).map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                  <option value="Custom">✏️ + Custom Category (Type your own)...</option>
                </select>

                {isUploadCustomCategory && (
                  <div className="mt-2 space-y-1">
                    <input
                      type="text"
                      placeholder="Type custom category name (e.g. MS Chouhan, Allen DPP)..."
                      value={uploadCustomCategory}
                      onChange={(e) => setUploadCustomCategory(e.target.value)}
                      className="w-full bg-slate-950 border border-purple-500/60 rounded-xl px-3 py-2 text-purple-300 outline-none focus:border-purple-400"
                      autoFocus
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="text-slate-300 font-bold block mb-1">Custom Title (Optional):</label>
                <input
                  type="text"
                  placeholder="e.g. Thermodynamics Advanced DPP #01"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="text-slate-300 font-bold block mb-1">Select PDF File:</label>
                <div className="border-2 border-dashed border-slate-700 rounded-xl p-4 text-center hover:border-cyan-500 transition-all bg-slate-950/60">
                  <input
                    type="file"
                    accept="application/pdf"
                    id="pdf-vault-file"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        setUploadFile(e.target.files[0]);
                        if (!uploadTitle.trim()) {
                          setUploadTitle(e.target.files[0].name.replace(/\.[^/.]+$/, ''));
                        }
                      }
                    }}
                    className="hidden"
                  />
                  <label htmlFor="pdf-vault-file" className="cursor-pointer block">
                    <UploadCloud className="w-8 h-8 text-cyan-400 mx-auto mb-1.5 opacity-80" />
                    {uploadFile ? (
                      <div>
                        <span className="text-cyan-300 font-bold block">{uploadFile.name}</span>
                        <span className="text-slate-500 text-[10px]">{(uploadFile.size / (1024 * 1024)).toFixed(2)} MB • Click to change</span>
                      </div>
                    ) : (
                      <div>
                        <span className="text-slate-300 font-semibold block">Click to browse PDF</span>
                        <span className="text-slate-500 text-[10px]">Supports all PDF documents</span>
                      </div>
                    )}
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button 
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="px-3 py-1.5 rounded-xl text-xs bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  disabled={!uploadFile || isUploading}
                  className="px-4 py-1.5 rounded-xl text-xs font-bold bg-emerald-500 text-black hover:bg-emerald-400 flex items-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-500/20 disabled:opacity-40"
                >
                  {isUploading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Uploading...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload to Vault</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: EDIT RESOURCE CATEGORY & DETAILS */}
      {editingResource && (
        <div 
          onClick={() => setEditingResource(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-6"
        >
          <div 
            onClick={e => e.stopPropagation()}
            className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-lg w-full relative shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-purple-500/10 border border-purple-500/30 rounded-xl text-purple-400">
                  <Edit2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white tracking-wide">
                    Edit Category & Details
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Change subject, assign a new category tag, or rename this document
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setEditingResource(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              {/* Subject Selector */}
              <div>
                <label className="text-slate-300 font-bold block mb-1">Subject:</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'Physics', label: '⚛️ Physics', border: 'border-sky-500 text-sky-300 bg-sky-500/15' },
                    { id: 'Chemistry', label: '🧪 Chemistry', border: 'border-emerald-500 text-emerald-300 bg-emerald-500/15' },
                    { id: 'Mathematics', label: '📐 Mathematics', border: 'border-purple-500 text-purple-300 bg-purple-500/15' }
                  ].map(sub => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        const newSubject = sub.id;
                        const defaultCat = (SUBJECT_CATEGORIES[newSubject] || [])[0] || 'General';
                        setEditResourceForm({
                          ...editResourceForm,
                          subject: newSubject,
                          category: defaultCat,
                          isCustomCategory: false
                        });
                      }}
                      className={`py-2 px-2 rounded-xl font-bold border transition-all cursor-pointer ${
                        editResourceForm.subject === sub.id ? sub.border : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Category Selector with Custom Option */}
              <div>
                <label className="text-slate-300 font-bold block mb-1">
                  Category Tag ({editResourceForm.subject}):
                </label>
                <select
                  value={editResourceForm.isCustomCategory ? 'Custom' : editResourceForm.category}
                  onChange={(e) => {
                    if (e.target.value === 'Custom') {
                      setEditResourceForm({ ...editResourceForm, isCustomCategory: true, category: 'Custom' });
                    } else {
                      setEditResourceForm({ ...editResourceForm, isCustomCategory: false, category: e.target.value });
                    }
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-cyan-500"
                >
                  {(SUBJECT_CATEGORIES[editResourceForm.subject] || []).map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                  <option value="Custom">✏️ + Custom Category (Type your own)...</option>
                </select>

                {editResourceForm.isCustomCategory && (
                  <div className="mt-2 space-y-1">
                    <input
                      type="text"
                      placeholder="Type custom category name..."
                      value={editResourceForm.customCategory}
                      onChange={(e) => setEditResourceForm({ ...editResourceForm, customCategory: e.target.value })}
                      className="w-full bg-slate-950 border border-purple-500/60 rounded-xl px-3 py-2 text-purple-300 outline-none focus:border-purple-400"
                      autoFocus
                    />
                    <span className="text-[10px] text-slate-500 block">
                      This custom category will be added to your filter bar for {editResourceForm.subject}.
                    </span>
                  </div>
                )}
              </div>

              {/* Title Input */}
              <div>
                <label className="text-slate-300 font-bold block mb-1">Title:</label>
                <input
                  type="text"
                  value={editResourceForm.title}
                  onChange={(e) => setEditResourceForm({ ...editResourceForm, title: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none focus:border-cyan-500"
                />
              </div>

              {/* File Info Read-Only */}
              <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl space-y-1 font-mono text-[11px] text-slate-400">
                <div>Filename: <span className="text-slate-300">{editingResource.filename}</span></div>
                <div>Pages: <span className="text-cyan-400">{editingResource.total_pages || 1}</span> • Size: <span className="text-cyan-400">{editingResource.file_size_mb || 0} MB</span></div>
              </div>

              {/* Actions */}
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button 
                  type="button"
                  onClick={() => setEditingResource(null)}
                  className="px-3 py-1.5 rounded-xl text-xs bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button 
                  type="button"
                  onClick={handleSaveResourceEdit}
                  className="px-4 py-1.5 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white flex items-center gap-1.5 cursor-pointer shadow-lg shadow-purple-600/20"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Changes</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Profile Switcher & PIN Lock Modal */}
      {(showProfileModal || !isUnlocked) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-[#090e1a] border border-cyan-500/40 rounded-2xl max-w-md w-full p-6 shadow-2xl shadow-cyan-500/20 text-slate-100 relative">
            {/* Close button only if already unlocked (switching profile) */}
            {isUnlocked && (
              <button 
                onClick={() => {
                  setShowProfileModal(false);
                  setPinError('');
                  setPinInput('');
                }}
                className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800/80 cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            )}

            {/* Header */}
            <div className="flex items-center gap-3 mb-5">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-cyan-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-cyan-500/30">
                <Shield className="w-6 h-6 text-white" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
                  JEE Profile & PIN Security
                </h3>
                <p className="text-xs text-slate-400">
                  {profileModalTab === 'select' 
                    ? 'Select your student profile and enter PIN' 
                    : 'Create a private personal profile for a friend'}
                </p>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-slate-800 mb-5">
              <button
                onClick={() => {
                  setProfileModalTab('select');
                  setPinError('');
                }}
                className={`pb-2 px-3 text-xs font-semibold border-b-2 cursor-pointer transition-colors flex items-center gap-1.5 ${
                  profileModalTab === 'select'
                    ? 'border-cyan-400 text-cyan-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Unlock Profile</span>
              </button>
              <button
                onClick={() => {
                  setProfileModalTab('create');
                  setCreateFriendError('');
                }}
                className={`pb-2 px-3 text-xs font-semibold border-b-2 cursor-pointer transition-colors flex items-center gap-1.5 ${
                  profileModalTab === 'create'
                    ? 'border-purple-400 text-purple-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>+ New Friend Profile</span>
              </button>
            </div>

            {/* Tab 1: Unlock Profile */}
            {profileModalTab === 'select' && (
              <form onSubmit={handleVerifyPin} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-2">
                    Select Profile:
                  </label>
                  <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto pr-1">
                    {(studentsList.length > 0 ? studentsList : [{ id: 'CON668', name: 'Rajan Thakral', institute: 'Concept Suratgarh', is_primary: 1 }]).map((stu) => {
                      const isSelected = (selectedStudentForLogin ? selectedStudentForLogin.id : currentStudentId) === stu.id;
                      return (
                        <div
                          key={stu.id}
                          onClick={() => {
                            setSelectedStudentForLogin(stu);
                            setPinError('');
                          }}
                          className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                            isSelected
                              ? 'border-cyan-400/80 bg-cyan-950/40 shadow-sm shadow-cyan-500/20'
                              : 'border-slate-800 bg-slate-900/60 hover:border-slate-700 hover:bg-slate-900'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs ${
                              stu.is_primary ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                            }`}>
                              {stu.name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
                                {stu.name}
                                {stu.is_primary ? (
                                  <span className="text-[9px] bg-amber-500/20 text-amber-300 px-1 py-0.2 rounded font-mono">PRIMARY</span>
                                ) : (
                                  <span className="text-[9px] bg-emerald-500/20 text-emerald-300 px-1 py-0.2 rounded font-mono">STUDENT</span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono">
                                ID: {stu.id} • {stu.institute || 'Concept Suratgarh'}
                              </div>
                            </div>
                          </div>
                          {isSelected && (
                            <CheckCircle2 className="w-4 h-4 text-cyan-400" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* PIN Input */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-300 flex items-center gap-1">
                      <Key className="w-3.5 h-3.5 text-cyan-400" />
                      <span>4-Digit Security PIN:</span>
                    </label>
                    {(selectedStudentForLogin?.id === 'CON668' || (!selectedStudentForLogin && currentStudentId === 'CON668')) && (
                      <span className="text-[10px] text-slate-500 font-mono">Default: 2027</span>
                    )}
                  </div>
                  <input
                    type="password"
                    maxLength={8}
                    autoFocus
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value);
                      setPinError('');
                    }}
                    placeholder="••••"
                    className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-4 py-2.5 text-center text-xl tracking-[0.4em] font-mono text-white outline-none shadow-inner"
                  />
                </div>

                {pinError && (
                  <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                    <span>{pinError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isPinVerifying}
                  className="w-full py-2.5 rounded-xl font-bold text-xs bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-black flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-cyan-500/25 transition-all active:scale-[0.98] disabled:opacity-60"
                >
                  {isPinVerifying ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Verifying Security PIN...</span>
                    </>
                  ) : (
                    <>
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Unlock & Access Dashboard</span>
                    </>
                  )}
                </button>
              </form>
            )}

            {/* Tab 2: Create Friend Profile */}
            {profileModalTab === 'create' && (
              <form onSubmit={handleCreateFriendProfile} className="space-y-3.5">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Friend's Full Name:
                  </label>
                  <input
                    type="text"
                    required
                    value={newFriendName}
                    onChange={(e) => setNewFriendName(e.target.value)}
                    placeholder="e.g. Aman Sharma"
                    className="w-full bg-slate-950 border border-slate-700 focus:border-purple-400 rounded-xl px-3 py-2 text-xs text-white outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Coaching / Institute:
                  </label>
                  <input
                    type="text"
                    value={newFriendInstitute}
                    onChange={(e) => setNewFriendInstitute(e.target.value)}
                    placeholder="Concept Suratgarh"
                    className="w-full bg-slate-950 border border-slate-700 focus:border-purple-400 rounded-xl px-3 py-2 text-xs text-white outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">
                      4-Digit PIN:
                    </label>
                    <input
                      type="password"
                      maxLength={6}
                      required
                      value={newFriendPin}
                      onChange={(e) => setNewFriendPin(e.target.value)}
                      placeholder="••••"
                      className="w-full bg-slate-950 border border-slate-700 focus:border-purple-400 rounded-xl px-3 py-2 text-xs text-center font-mono tracking-widest text-white outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">
                      Confirm PIN:
                    </label>
                    <input
                      type="password"
                      maxLength={6}
                      required
                      value={newFriendConfirmPin}
                      onChange={(e) => setNewFriendConfirmPin(e.target.value)}
                      placeholder="••••"
                      className="w-full bg-slate-950 border border-slate-700 focus:border-purple-400 rounded-xl px-3 py-2 text-xs text-center font-mono tracking-widest text-white outline-none"
                    />
                  </div>
                </div>

                {createFriendError && (
                  <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                    <span>{createFriendError}</span>
                  </div>
                )}

                <div className="p-2.5 bg-slate-950/70 border border-slate-800 rounded-xl text-[11px] text-slate-400 space-y-1">
                  <p className="text-cyan-300 font-semibold flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> 100% Private Student Data:
                  </p>
                  <p>
                    Your friend gets an isolated tracker for test marks, mistake notebook, and study logs, while sharing the 58-test DTS syllabus and Physics challenges.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isCreatingFriend}
                  className="w-full py-2.5 rounded-xl font-bold text-xs bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-purple-500/25 transition-all active:scale-[0.98] disabled:opacity-60"
                >
                  {isCreatingFriend ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Creating Profile...</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Create Profile & Start Tracking</span>
                    </>
                  )}
                </button>
              </form>
            )}

            {/* Cloud Storage & Auto-Backup Status Footer */}
            {storageStatus && (() => {
              const hasRestoreErr = storageStatus.last_restore_ok === false && storageStatus.last_restore_error && storageStatus.last_restore_error !== 'No cloud backup found yet';
              const isHealthy = storageStatus.cloud_configured && storageStatus.last_sync_ok !== false && !storageStatus.last_sync_error && !hasRestoreErr;
              return (
                <div className={`mt-4 px-3 py-2 rounded-xl border text-[11px] flex items-center justify-between gap-2 ${
                  isHealthy
                    ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-300'
                    : 'bg-amber-950/30 border-amber-500/30 text-amber-300'
                }`}>
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${
                        isHealthy ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                      }`} />
                      <span className="truncate font-medium">
                        {storageStatus.cloud_configured
                          ? (storageStatus.last_sync_error
                              ? `Cloud Sync Error: ${storageStatus.last_sync_error}`
                              : hasRestoreErr
                                ? `Cloud Restore Error: ${storageStatus.last_restore_error}`
                                : `Cloud Backup Active (${storageStatus.cloud_name || 'Cloudinary'})`)
                          : 'Cloud Backup OFF (Set CLOUDINARY_URL in Render)'}
                      </span>
                    </div>
                    {storageStatus.cloud_configured && (
                      <span className="text-[10px] text-slate-400 pl-3.5 truncate">
                        {storageStatus.last_sync_ok
                          ? `Synced ${storageStatus.synced_students ?? ''} profiles, ${storageStatus.synced_tests ?? ''} tests`
                          : storageStatus.last_restore_ok
                            ? `Restored ${storageStatus.restored_students_count} profiles, ${storageStatus.synced_tests ?? ''} tests`
                            : 'Waiting for cloud sync/restore'}
                      </span>
                    )}
                  </div>
                  {storageStatus.cloud_configured && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isManualCloudSyncing}
                        onClick={async () => {
                          setIsManualCloudSyncing(true);
                          try {
                            const r = await fetch('/api/cloud-recover', { method: 'POST' });
                            if (r.ok) {
                              const updated = await r.json();
                              setStorageStatus(prev => ({ ...prev, ...updated }));
                              await fetchData();
                            }
                          } catch (e) {
                            console.error('Cloud recover error:', e);
                          } finally {
                            setIsManualCloudSyncing(false);
                          }
                        }}
                        className="px-2 py-1 rounded-lg bg-emerald-900/60 hover:bg-emerald-800/70 text-emerald-200 text-[10px] font-semibold cursor-pointer border border-emerald-500/40 disabled:opacity-50"
                        title="Scan all Cloudinary backups & merge missing friend data"
                      >
                        {isManualCloudSyncing ? '...' : 'Recover'}
                      </button>
                      <button
                        type="button"
                        disabled={isManualCloudSyncing}
                        onClick={async () => {
                          setIsManualCloudSyncing(true);
                          try {
                            const r = await fetch('/api/storage-sync', { method: 'POST' });
                            if (r.ok) {
                              const updated = await r.json();
                              setStorageStatus(prev => ({ ...prev, ...updated }));
                            }
                          } catch (e) {
                            console.error('Manual cloud sync error:', e);
                          } finally {
                            setIsManualCloudSyncing(false);
                          }
                        }}
                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[10px] font-semibold cursor-pointer border border-slate-700 disabled:opacity-50"
                      >
                        {isManualCloudSyncing ? 'Syncing...' : 'Sync Now'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Change PIN Modal */}
      {showChangePinModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-[#090e1a] border border-amber-500/40 rounded-2xl max-w-sm w-full p-6 shadow-2xl shadow-amber-500/20 text-slate-100 relative">
            <button 
              onClick={() => {
                setShowChangePinModal(false);
                setChangePinError('');
                setChangePinSuccess('');
              }}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800/80 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center">
                <Key className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Change Security PIN</h3>
                <p className="text-[11px] text-slate-400">For {profile.student_name} ({currentStudentId})</p>
              </div>
            </div>

            <form onSubmit={handleUpdatePin} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Current PIN:</label>
                <input
                  type="password"
                  maxLength={6}
                  required
                  autoFocus
                  value={oldPinInput}
                  onChange={(e) => setOldPinInput(e.target.value)}
                  placeholder="••••"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono tracking-widest text-white outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">New 4-Digit PIN:</label>
                <input
                  type="password"
                  maxLength={6}
                  required
                  value={newPinInput}
                  onChange={(e) => setNewPinInput(e.target.value)}
                  placeholder="••••"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono tracking-widest text-white outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Confirm New PIN:</label>
                <input
                  type="password"
                  maxLength={6}
                  required
                  value={confirmNewPinInput}
                  onChange={(e) => setConfirmNewPinInput(e.target.value)}
                  placeholder="••••"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono tracking-widest text-white outline-none focus:border-amber-400"
                />
              </div>

              {changePinError && (
                <div className="p-2 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-xs flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                  <span>{changePinError}</span>
                </div>
              )}

              {changePinSuccess && (
                <div className="p-2 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-300 text-xs flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                  <span>{changePinSuccess}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button 
                  type="button"
                  onClick={() => setShowChangePinModal(false)}
                  className="px-3 py-1.5 rounded-xl text-xs bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  disabled={isUpdatingPin}
                  className="px-4 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black flex items-center gap-1.5 cursor-pointer shadow-lg shadow-amber-500/20 disabled:opacity-60"
                >
                  {isUpdatingPin ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Update PIN</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 6: FULL-SCREEN QUESTION SCREENSHOT REVISION PREVIEW */}
      {previewSnap && (() => {
        const navSnaps = chapterSnaps.filter(s => {
          if (s.subject !== snapSubject) return false;
          if (snapChapter !== 'ALL' && s.chapter !== snapChapter) return false;
          if (snapFilterStatus === 'Revised' && !s.revised) return false;
          if (snapFilterStatus === 'To Revise' && s.revised) return false;
          if (['Important', 'Doubt', 'Formula', 'PYQ', 'Revision'].includes(snapFilterStatus) && s.tag !== snapFilterStatus) return false;
          return true;
        });
        const curIdx = navSnaps.findIndex(x => x.id === previewSnap.id);
        const hasMultiple = navSnaps.length > 1;
        return (
          <div
            onClick={() => setPreviewSnap(null)}
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-[#090e1a] border border-slate-700/80 rounded-2xl max-w-6xl w-full max-h-[92vh] flex flex-col lg:flex-row overflow-hidden shadow-2xl"
            >
              {/* Left: Full Resolution Question Screenshot */}
              <div className="flex-1 bg-slate-950 relative flex items-center justify-center p-4 min-h-[45vh] lg:min-h-[75vh] overflow-auto">
                <img
                  src={previewSnap.image_url}
                  alt={previewSnap.title || previewSnap.chapter}
                  className="max-w-full max-h-[78vh] object-contain rounded-lg"
                />

                {hasMultiple && curIdx >= 0 && (
                  <>
                    <button
                      onClick={() => openSnapPreview(navSnaps[(curIdx - 1 + navSnaps.length) % navSnaps.length])}
                      className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/75 hover:bg-slate-800 text-white border border-slate-700 cursor-pointer shadow-lg"
                      title="Previous Question (Left Arrow)"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      onClick={() => openSnapPreview(navSnaps[(curIdx + 1) % navSnaps.length])}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/75 hover:bg-slate-800 text-white border border-slate-700 cursor-pointer shadow-lg"
                      title="Next Question (Right Arrow)"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/80 border border-slate-700 text-xs font-mono text-slate-200">
                      {curIdx + 1} / {navSnaps.length} (← / → keys)
                    </div>
                  </>
                )}
              </div>

              {/* Right: Revision Notes, Tag, Status Controls */}
              <div className="w-full lg:w-88 border-t lg:border-t-0 lg:border-l border-slate-800 p-5 flex flex-col justify-between gap-4 bg-[#0b1220]">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                        {previewSnap.subject} • {previewSnap.chapter}
                      </span>
                      <h3 className="text-sm font-bold text-white mt-0.5">
                        Revision Details
                      </h3>
                    </div>
                    <button
                      onClick={() => setPreviewSnap(null)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-300 block mb-1">Question Title:</label>
                    <input
                      type="text"
                      value={previewEditTitle}
                      onChange={(e) => setPreviewEditTitle(e.target.value)}
                      placeholder="e.g. JEE Main 2024 Shift 2"
                      className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-3 py-2 text-xs text-white outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-300 block mb-1">Tag:</label>
                    <select
                      value={previewEditTag}
                      onChange={(e) => setPreviewEditTag(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-3 py-2 text-xs text-white outline-none"
                    >
                      <option value="Revision">📌 Revision</option>
                      <option value="Important">⭐ Important</option>
                      <option value="Doubt">❓ Doubt</option>
                      <option value="PYQ">🎯 PYQ</option>
                      <option value="Formula">📐 Formula</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-300 block mb-1">Solution Hint / Key Concept:</label>
                    <textarea
                      rows={4}
                      value={previewEditNote}
                      onChange={(e) => setPreviewEditNote(e.target.value)}
                      placeholder="Write quick formula or trick to remember before test..."
                      className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-3 py-2 text-xs text-white outline-none resize-none"
                    />
                  </div>

                  <button
                    disabled={isSavingPreview}
                    onClick={async () => {
                      setIsSavingPreview(true);
                      await handleUpdateChapterSnap(previewSnap.id, {
                        title: previewEditTitle,
                        note: previewEditNote,
                        tag: previewEditTag
                      });
                      setIsSavingPreview(false);
                    }}
                    className="w-full py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSavingPreview ? 'Saving...' : 'Save Notes & Tag'}</span>
                  </button>
                </div>

                <div className="space-y-2 pt-3 border-t border-slate-800">
                  <button
                    onClick={() => handleUpdateChapterSnap(previewSnap.id, { revised: previewSnap.revised ? 0 : 1 })}
                    className={`w-full py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer border ${
                      previewSnap.revised
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : 'bg-slate-800 hover:bg-slate-700 text-white border-slate-700'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{previewSnap.revised ? 'Marked as Revised ✓' : 'Mark as Revised'}</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <a
                      href={previewSnap.image_url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Full Tab</span>
                    </a>
                    <button
                      onClick={() => handleDeleteChapterSnap(previewSnap.id)}
                      className="px-3 py-2 rounded-xl bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* FOOTER */}
      <footer className="border-t border-slate-800/80 py-4 px-6 text-center text-xs text-slate-500">
        JEE Test Analyzer • Concept Suratgarh (CON668) • Localhost:5173
      </footer>

    </div>
  );
}
