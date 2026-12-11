import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen, Calendar, CheckCircle2, Circle, Clock, ExternalLink,
  Plus, Trash2, Pencil, Users, BarChart3, Award, AlertTriangle,
  ChevronRight, ChevronLeft, ChevronDown, ListChecks, FileText,
  FlaskConical, Presentation, Info, X, Link as LinkIcon, StickyNote,
  Search, Bell, Sparkles
} from 'lucide-react';
import {
  collection, doc, onSnapshot, setDoc, addDoc, updateDoc, deleteDoc
} from 'firebase/firestore';
import { db } from './firebase';
import {
  GROUPS, ROOT_ADMIN_USERNAMES, BOT_USERNAME, DAYS_UA,
  getTodayDayId, calcWeekParity, getDeadlineBadge
} from './constants';

export default function App() {
  const [tgUser, setTgUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  const [activeGroup, setActiveGroup] = useState(() => localStorage.getItem('lkflow_group') || '');
  const [activeTab, setActiveTab] = useState('today');
  const [rolePreview, setRolePreview] = useState('admin');
  const [dbError, setDbError] = useState('');

  const [semesters, setSemesters] = useState([]);
  const [activeSemesterId, setActiveSemesterId] = useState('');
  const [subjects, setSubjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [schedule, setSchedule] = useState([]);
  const [members, setMembers] = useState([]);
  const [membersLoaded, setMembersLoaded] = useState(false);
  const [customLists, setCustomLists] = useState([]);

  const [userProgress, setUserProgress] = useState({});
  const [userBonuses, setUserBonuses] = useState({});
  const [userExams, setUserExams] = useState({});
  const [allProgress, setAllProgress] = useState({});

  const [selectedSubjectId, setSelectedSubjectId] = useState(null);
  const [subjectSection, setSubjectSection] = useState('lab');
  const [selectedDay, setSelectedDay] = useState(getTodayDayId);
  const [weekParity, setWeekParity] = useState('1');
  const [weekAutoSet, setWeekAutoSet] = useState(false);
  const [showDoneDeadlines, setShowDoneDeadlines] = useState(false);
  const [activeListId, setActiveListId] = useState('');
  const [adminGradeSubjectId, setAdminGradeSubjectId] = useState('');

  const [memberSearch, setMemberSearch] = useState('');
  const [memberRoleFilter, setMemberRoleFilter] = useState('all');

  const [localNotes, setLocalNotes] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('lkflow_notes') || '{}');
    } catch {
      return {};
    }
  });

  useEffect(() => {
    localStorage.setItem('lkflow_notes', JSON.stringify(localNotes));
  }, [localNotes]);

  const [modal, setModal] = useState(null);
  const [editingItemId, setEditingItemId] = useState(null);

  const [semForm, setSemForm] = useState({ name: '', startDate: '' });
  const [subjForm, setSubjForm] = useState({ name: '', teacher: '', meetLink: '', controlType: 'credit' });
  const [taskForm, setTaskForm] = useState({ type: 'lab', title: '', description: '', deadline: '', maxScore: 10, link: '' });
  const [lessonForm, setLessonForm] = useState({
    day: 1, week: 'all', time: '08:30 – 10:05', subjectId: '', type: 'Лекція', room: 'Онлайн', meetLink: '', isElectiveSlot: false
  });
  const [electiveForm, setElectiveForm] = useState({
    slotId: '', name: '', teacher: '', meetLink: '', controlType: 'credit'
  });
  const [syllabusForm, setSyllabusForm] = useState({ description: '', rso: '', contacts: '', links: [], linkTitle: '', linkUrl: '' });
  const [newListTitle, setNewListTitle] = useState('');
  const [listItemForm, setListItemForm] = useState({ number: '', fullName: '', extra: '', tgUsername: '' });
  const [newEditorUsername, setNewEditorUsername] = useState('');

  // 1. Ініціалізація Telegram WebApp
  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    if (tg) {
      tg.ready();
      tg.expand();
      if (tg.setHeaderColor) tg.setHeaderColor('#0B0F19');
      if (tg.setBackgroundColor) tg.setBackgroundColor('#0B0F19');
    }
    const u = tg?.initDataUnsafe?.user;
    if (u) {
      setTgUser({
        id: String(u.id),
        username: (u.username || '').toLowerCase(),
        firstName: u.first_name || 'Студент',
        lastName: u.last_name || ''
      });
    } else {
      setTgUser({
        id: 'local-admin',
        username: 'calverique',
        firstName: 'Адмін',
        lastName: ''
      });
    }
    setAuthReady(true);
  }, []);

  // 2. Підписка на колекції Firestore
  useEffect(() => {
    const handleErr = (err) => setDbError(`Помилка бази: ${err.message}`);

    const unsubSem = onSnapshot(collection(db, 'semesters'), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      setSemesters(list);
    }, handleErr);

    const unsubSubj = onSnapshot(collection(db, 'subjects'), (snap) => {
      setSubjects(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, handleErr);

    const unsubTasks = onSnapshot(collection(db, 'tasks'), (snap) => {
      setTasks(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, handleErr);

    const unsubSched = onSnapshot(collection(db, 'schedule'), (snap) => {
      setSchedule(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, handleErr);

    const unsubMembers = onSnapshot(collection(db, 'members'), (snap) => {
      setMembers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setMembersLoaded(true);
    }, handleErr);

    const unsubLists = onSnapshot(collection(db, 'lists'), (snap) => {
      setCustomLists(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, handleErr);

    return () => {
      unsubSem();
      unsubSubj();
      unsubTasks();
      unsubSched();
      unsubMembers();
      unsubLists();
    };
  }, []);

  const currentMemberRecord = useMemo(() => {
    if (!tgUser) return null;
    return members.find((m) => m.id === tgUser.id) || null;
  }, [members, tgUser]);

  // Синхронізація групи з профілем користувача
  useEffect(() => {
    if (currentMemberRecord?.group && !activeGroup) {
      setActiveGroup(currentMemberRecord.group);
      localStorage.setItem('lkflow_group', currentMemberRecord.group);
    }
  }, [currentMemberRecord, activeGroup]);

  // Авто-реєстрація користувача в базі при вході (тільки після завантаження бази)
  useEffect(() => {
    if (!authReady || !membersLoaded || !tgUser || !activeGroup) return;

    const existing = members.find((m) => m.id === tgUser.id);
    const preInvited = tgUser.username
      ? members.find((m) => m.id === `pre-${tgUser.username}` || (m.id.startsWith('pre-') && (m.username || '').toLowerCase() === tgUser.username))
      : null;

    const isRoot = ROOT_ADMIN_USERNAMES.includes(tgUser.username);
    const fullName = `${tgUser.firstName} ${tgUser.lastName}`.trim();

    if (!existing) {
      const assignedRole = isRoot ? 'admin' : preInvited?.role || 'student';
      const assignedGroup = preInvited?.group || activeGroup;

      setDoc(doc(db, 'members', tgUser.id), {
        name: fullName,
        username: tgUser.username,
        role: assignedRole,
        group: assignedGroup,
        botStarted: false,
        electives: {},
        joinedAt: Date.now()
      }, { merge: true }).catch(() => {});

      if (preInvited) {
        deleteDoc(doc(db, 'members', preInvited.id)).catch(() => {});
      }
    } else {
      const updates = {};
      if (isRoot && existing.role !== 'admin') {
        updates.role = 'admin';
      } else if (preInvited && preInvited.role === 'editor' && existing.role !== 'editor') {
        updates.role = 'editor';
      }
      if (tgUser.username && existing.username !== tgUser.username) {
        updates.username = tgUser.username;
      }
      if (Object.keys(updates).length > 0) {
        updateDoc(doc(db, 'members', tgUser.id), updates).catch(() => {});
      }
      if (preInvited) {
        deleteDoc(doc(db, 'members', preInvited.id)).catch(() => {});
      }
    }
  }, [authReady, membersLoaded, tgUser, members, activeGroup]);

  // Підписка на особистий прогрес
  useEffect(() => {
    if (!tgUser) return;
    const unsub = onSnapshot(doc(db, 'progress', tgUser.id), (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        setUserProgress(d.tasks || {});
        setUserBonuses(d.bonuses || {});
        setUserExams(d.exams || {});
      } else {
        setUserProgress({});
        setUserBonuses({});
        setUserExams({});
      }
    });
    return () => unsub();
  }, [tgUser]);

  // Ролі
  const realRole = useMemo(() => {
    if (!tgUser) return 'student';
    if (ROOT_ADMIN_USERNAMES.includes(tgUser.username)) return 'admin';
    return currentMemberRecord?.role || 'student';
  }, [tgUser, currentMemberRecord]);

  const realIsAdmin = realRole === 'admin';
  const effectiveRole = realIsAdmin ? rolePreview : realRole;
  const isAdmin = effectiveRole === 'admin';
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'editor';

  useEffect(() => {
    if (!isAdmin && (activeTab === 'grades' || activeTab === 'members')) {
      setActiveTab('today');
    }
  }, [isAdmin, activeTab]);

  useEffect(() => {
    if (!isAdmin) return;
    const unsub = onSnapshot(collection(db, 'progress'), (snap) => {
      const map = {};
      snap.docs.forEach((d) => {
        map[d.id] = d.data();
      });
      setAllProgress(map);
    });
    return () => unsub();
  }, [isAdmin]);

  // Фільтрація по активній групі
  const groupSemesters = useMemo(
    () => semesters.filter((s) => (s.group || 'lk52') === activeGroup),
    [semesters, activeGroup]
  );

  useEffect(() => {
    if (groupSemesters.length === 0) {
      setActiveSemesterId('');
      return;
    }
    if (!groupSemesters.some((s) => s.id === activeSemesterId)) {
      setActiveSemesterId(groupSemesters[groupSemesters.length - 1].id);
      setWeekAutoSet(false);
    }
  }, [groupSemesters, activeSemesterId]);

  const activeSemester = useMemo(
    () => groupSemesters.find((s) => s.id === activeSemesterId) || null,
    [groupSemesters, activeSemesterId]
  );

  useEffect(() => {
    if (activeSemester?.startDate && !weekAutoSet) {
      setWeekParity(calcWeekParity(activeSemester.startDate));
      setWeekAutoSet(true);
    }
  }, [activeSemester, weekAutoSet]);

  // Вибіркові дисципліни студента
  const myElectives = useMemo(
    () => currentMemberRecord?.electives || {},
    [currentMemberRecord]
  );

  // Звичайні предмети семестру + віртуальні картки вибіркових предметів студента
  const semSubjects = useMemo(() => {
    const regular = subjects.filter(
      (s) => s.semesterId === activeSemesterId && (s.group || 'lk52') === activeGroup
    );
    const electiveList = Object.entries(myElectives)
      .filter(([, val]) => val && val.semesterId === activeSemesterId && (val.group || 'lk52') === activeGroup)
      .map(([slotId, val]) => ({
        id: `elective_${slotId}`,
        slotId,
        isElective: true,
        name: val.name || 'Вибіркова дисципліна',
        teacher: val.teacher || 'Не вказано',
        meetLink: val.meetLink || '',
        controlType: val.controlType || 'credit',
        syllabus: val.syllabus || {}
      }));
    return [...regular, ...electiveList];
  }, [subjects, activeSemesterId, activeGroup, myElectives]);

  // Завдання семестру (особисті вибіркові видимі тільки власнику)
  const semTasks = useMemo(
    () =>
      tasks.filter((t) => {
        if (t.semesterId !== activeSemesterId || (t.group || 'lk52') !== activeGroup) return false;
        if (t.isElective) {
          return t.ownerId === tgUser?.id;
        }
        return true;
      }),
    [tasks, activeSemesterId, activeGroup, tgUser]
  );

  const semSchedule = useMemo(
    () => schedule.filter((l) => l.semesterId === activeSemesterId && (l.group || 'lk52') === activeGroup),
    [schedule, activeSemesterId, activeGroup]
  );

  const selectedSubject = useMemo(
    () => semSubjects.find((s) => s.id === selectedSubjectId) || null,
    [semSubjects, selectedSubjectId]
  );

  const groupLists = useMemo(
    () => customLists.filter((l) => (l.group || 'lk52') === activeGroup),
    [customLists, activeGroup]
  );

  useEffect(() => {
    if (groupLists.length === 0) {
      setActiveListId('');
      return;
    }
    if (!groupLists.some((l) => l.id === activeListId)) {
      setActiveListId(groupLists[0].id);
    }
  }, [groupLists, activeListId]);

  const currentCustomList = useMemo(
    () => groupLists.find((l) => l.id === activeListId) || null,
    [groupLists, activeListId]
  );

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return members.filter((m) => {
      const role = m.role || 'student';
      if (memberRoleFilter === 'editor' && role !== 'editor') return false;
      if (memberRoleFilter === 'student' && role !== 'student') return false;
      if (!q) return true;
      return (
        (m.name || '').toLowerCase().includes(q) ||
        (m.username || '').toLowerCase().includes(q) ||
        (m.id || '').toLowerCase().includes(q)
      );
    });
  }, [members, memberSearch, memberRoleFilter]);

  const handleSelectInitialGroup = async (grpId) => {
    setActiveGroup(grpId);
    localStorage.setItem('lkflow_group', grpId);
    if (tgUser) {
      await setDoc(doc(db, 'members', tgUser.id), { group: grpId }, { merge: true }).catch(() => {});
    }
  };

  const handleSwitchGroup = (grpId) => {
    setActiveGroup(grpId);
    localStorage.setItem('lkflow_group', grpId);
    setSelectedSubjectId(null);
    setWeekAutoSet(false);
  };

  // Прогрес та бали
  const toggleTaskDone = async (taskId) => {
    if (!tgUser) return;
    const prev = userProgress[taskId] || { done: false, score: '' };
    const updated = { ...userProgress, [taskId]: { ...prev, done: !prev.done } };
    setUserProgress(updated);
    await setDoc(doc(db, 'progress', tgUser.id), { tasks: updated }, { merge: true });
  };

  const updateTaskScore = async (taskId, val, maxScore) => {
    if (!tgUser) return;
    let num = val === '' ? '' : Number(val);
    if (num !== '' && !Number.isNaN(num)) {
      num = Math.max(0, Math.min(Number(maxScore) || 100, num));
    }
    const prev = userProgress[taskId] || { done: false, score: '' };
    const autoDone = num !== '' && num > 0 ? true : prev.done;
    const updated = { ...userProgress, [taskId]: { ...prev, score: num, done: autoDone } };
    setUserProgress(updated);
    await setDoc(doc(db, 'progress', tgUser.id), { tasks: updated }, { merge: true });
  };

  const updateBonusScore = async (subjectId, val) => {
    if (!tgUser) return;
    const num = val === '' ? '' : Math.max(0, Number(val));
    const updated = { ...userBonuses, [subjectId]: num };
    setUserBonuses(updated);
    await setDoc(doc(db, 'progress', tgUser.id), { bonuses: updated }, { merge: true });
  };

  const updateExamScore = async (subjectId, val) => {
    if (!tgUser) return;
    const num = val === '' ? '' : Math.max(0, Math.min(50, Number(val)));
    const updated = { ...userExams, [subjectId]: num };
    setUserExams(updated);
    await setDoc(doc(db, 'progress', tgUser.id), { exams: updated }, { merge: true });
  };

  const calcSubjectStats = (subj, progMap = userProgress, bonusMap = userBonuses, examMap = userExams) => {
    const subjTasks = semTasks.filter((t) => t.subjectId === subj.id && t.type !== 'lecture');
    const maxTasks = subjTasks.reduce((acc, t) => acc + (Number(t.maxScore) || 0), 0);
    const earnedTasks = subjTasks.reduce((acc, t) => {
      const s = progMap[t.id]?.score;
      return acc + (s !== '' && s !== undefined && !Number.isNaN(Number(s)) ? Number(s) : 0);
    }, 0);
    const doneCount = subjTasks.filter((t) => progMap[t.id]?.done).length;
    const bonus = Number(bonusMap[subj.id]) || 0;
    const exam = Number(examMap[subj.id]) || 0;

    if (subj.controlType === 'exam') {
      const semesterTotal = Math.min(50, earnedTasks + bonus);
      const finalTotal = Math.min(100, semesterTotal + exam);
      return { maxTasks, earnedTasks, doneCount, totalCount: subjTasks.length, bonus, exam, semesterTotal, finalTotal };
    } else {
      const finalTotal = Math.min(100, earnedTasks + bonus);
      return { maxTasks, earnedTasks, doneCount, totalCount: subjTasks.length, bonus, exam: 0, semesterTotal: finalTotal, finalTotal };
    }
  };

  // Сповіщення про нове завдання через серверний API
  const sendNewTaskNotification = async (payload) => {
    try {
      await fetch('/api/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } catch {
      // Ігноруємо мережеві помилки сповіщень, щоб не блокувати UI
    }
  };

  // CRUD операції
  const handleSaveSemester = async (e) => {
    e.preventDefault();
    if (!semForm.name.trim()) return;
    const ref = await addDoc(collection(db, 'semesters'), {
      name: semForm.name.trim(),
      startDate: semForm.startDate || '',
      group: activeGroup,
      createdAt: Date.now()
    });
    setActiveSemesterId(ref.id);
    setWeekAutoSet(false);
    setSemForm({ name: '', startDate: '' });
    setModal(null);
  };

  const handleSaveSubject = async (e) => {
    e.preventDefault();
    if (!subjForm.name.trim() || !activeSemesterId) return;
    if (modal === 'editSubject' && selectedSubject) {
      if (selectedSubject.isElective && tgUser) {
        const updatedElectives = {
          ...myElectives,
          [selectedSubject.slotId]: {
            ...myElectives[selectedSubject.slotId],
            name: subjForm.name.trim(),
            teacher: subjForm.teacher.trim(),
            meetLink: subjForm.meetLink.trim(),
            controlType: subjForm.controlType
          }
        };
        await updateDoc(doc(db, 'members', tgUser.id), { electives: updatedElectives });
      } else {
        await updateDoc(doc(db, 'subjects', selectedSubject.id), {
          name: subjForm.name.trim(),
          teacher: subjForm.teacher.trim(),
          meetLink: subjForm.meetLink.trim(),
          controlType: subjForm.controlType
        });
      }
    } else {
      await addDoc(collection(db, 'subjects'), {
        semesterId: activeSemesterId,
        group: activeGroup,
        name: subjForm.name.trim(),
        teacher: subjForm.teacher.trim(),
        meetLink: subjForm.meetLink.trim(),
        controlType: subjForm.controlType,
        syllabus: { description: '', rso: '', contacts: '', links: [] }
      });
    }
    setSubjForm({ name: '', teacher: '', meetLink: '', controlType: 'credit' });
    setModal(null);
  };

  const handleDeleteSubject = async (subjId) => {
    if (!window.confirm('Видалити цей предмет і всі його завдання?')) return;
    await deleteDoc(doc(db, 'subjects', subjId));
    semTasks.filter((t) => t.subjectId === subjId).forEach((t) => deleteDoc(doc(db, 'tasks', t.id)));
    semSchedule.filter((l) => l.subjectId === subjId).forEach((l) => deleteDoc(doc(db, 'schedule', l.id)));
    setSelectedSubjectId(null);
  };

  const handleDeleteMyElective = async (slotId) => {
    if (!tgUser || !window.confirm('Видалити цю вибіркову дисципліну зі свого профілю?')) return;
    const updatedElectives = { ...myElectives };
    delete updatedElectives[slotId];
    await updateDoc(doc(db, 'members', tgUser.id), { electives: updatedElectives });
    semTasks
      .filter((t) => t.isElective && t.electiveSlotId === slotId && t.ownerId === tgUser.id)
      .forEach((t) => deleteDoc(doc(db, 'tasks', t.id)));
    setSelectedSubjectId(null);
  };

  const handleSaveTask = async (e) => {
    e.preventDefault();
    if (!taskForm.title.trim() || !selectedSubject) return;
    const isElective = Boolean(selectedSubject.isElective);
    const payload = {
      semesterId: activeSemesterId,
      group: activeGroup,
      subjectId: selectedSubject.id,
      isElective,
      electiveSlotId: isElective ? selectedSubject.slotId : '',
      ownerId: isElective ? tgUser?.id || '' : '',
      type: taskForm.type,
      title: taskForm.title.trim(),
      description: taskForm.description.trim(),
      deadline: taskForm.type === 'lecture' ? '' : taskForm.deadline,
      maxScore: taskForm.type === 'lecture' ? 0 : Number(taskForm.maxScore) || 0,
      link: taskForm.link.trim()
    };

    if (modal === 'editTask' && editingItemId) {
      await updateDoc(doc(db, 'tasks', editingItemId), payload);
    } else {
      await addDoc(collection(db, 'tasks'), { ...payload, createdAt: Date.now() });
      if (!isElective && taskForm.type !== 'lecture') {
        sendNewTaskNotification({
          group: activeGroup,
          subjectName: selectedSubject.name,
          title: payload.title,
          deadline: payload.deadline,
          isElective: false
        });
      }
    }
    setEditingItemId(null);
    setModal(null);
  };

  const handleSaveLesson = async (e) => {
    e.preventDefault();
    if (!lessonForm.isElectiveSlot && !lessonForm.subjectId) return;
    const payload = {
      semesterId: activeSemesterId,
      group: activeGroup,
      day: Number(lessonForm.day),
      week: lessonForm.week,
      time: lessonForm.time.trim(),
      subjectId: lessonForm.isElectiveSlot ? 'elective' : lessonForm.subjectId,
      isElectiveSlot: Boolean(lessonForm.isElectiveSlot),
      type: lessonForm.type,
      room: lessonForm.room.trim(),
      meetLink: lessonForm.meetLink.trim()
    };
    if (modal === 'editLesson' && editingItemId) {
      await updateDoc(doc(db, 'schedule', editingItemId), payload);
    } else {
      await addDoc(collection(db, 'schedule'), payload);
    }
    setEditingItemId(null);
    setModal(null);
  };

  // Налаштування особистої вибіркової дисципліни студентом
  const handleSaveMyElective = async (e) => {
    e.preventDefault();
    if (!tgUser || !electiveForm.slotId || !electiveForm.name.trim()) return;
    const updatedElectives = {
      ...myElectives,
      [electiveForm.slotId]: {
        semesterId: activeSemesterId,
        group: activeGroup,
        name: electiveForm.name.trim(),
        teacher: electiveForm.teacher.trim(),
        meetLink: electiveForm.meetLink.trim(),
        controlType: electiveForm.controlType,
        syllabus: myElectives[electiveForm.slotId]?.syllabus || { description: '', rso: '', contacts: '', links: [] }
      }
    };
    await setDoc(doc(db, 'members', tgUser.id), { electives: updatedElectives }, { merge: true });
    setModal(null);
  };

  const openEditSyllabus = () => {
    if (!selectedSubject) return;
    const syl = selectedSubject.syllabus || {};
    setSyllabusForm({
      description: syl.description || '',
      rso: syl.rso || '',
      contacts: syl.contacts || '',
      links: syl.links || [],
      linkTitle: '',
      linkUrl: ''
    });
    setModal('editSyllabus');
  };

  const handleSaveSyllabus = async (e) => {
    e.preventDefault();
    if (!selectedSubject) return;
    const newSyl = {
      description: syllabusForm.description,
      rso: syllabusForm.rso,
      contacts: syllabusForm.contacts,
      links: syllabusForm.links
    };
    if (selectedSubject.isElective && tgUser) {
      const updatedElectives = {
        ...myElectives,
        [selectedSubject.slotId]: {
          ...myElectives[selectedSubject.slotId],
          syllabus: newSyl
        }
      };
      await updateDoc(doc(db, 'members', tgUser.id), { electives: updatedElectives });
    } else {
      await updateDoc(doc(db, 'subjects', selectedSubject.id), { syllabus: newSyl });
    }
    setModal(null);
  };

  const handleCreateCustomList = async (e) => {
    e.preventDefault();
    if (!newListTitle.trim()) return;
    const ref = await addDoc(collection(db, 'lists'), {
      title: newListTitle.trim(),
      group: activeGroup,
      isMain: false,
      items: []
    });
    setActiveListId(ref.id);
    setNewListTitle('');
    setModal(null);
  };

  const handleDeleteCustomList = async (listId) => {
    if (!window.confirm('Видалити цей список?')) return;
    await deleteDoc(doc(db, 'lists', listId));
  };

  const handleSaveListItem = async (e) => {
    e.preventDefault();
    if (!currentCustomList || !listItemForm.fullName.trim()) return;
    const items = [...(currentCustomList.items || [])];
    if (modal === 'editListItem' && editingItemId) {
      const idx = items.findIndex((i) => i.id === editingItemId);
      if (idx !== -1) {
        items[idx] = { ...items[idx], ...listItemForm };
      }
    } else {
      items.push({
        id: String(Date.now()),
        number: listItemForm.number || String(items.length + 1),
        fullName: listItemForm.fullName.trim(),
        extra: listItemForm.extra.trim(),
        tgUsername: listItemForm.tgUsername.replace('@', '').trim()
      });
    }
    items.sort((a, b) => (Number(a.number) || 999) - (Number(b.number) || 999));
    await updateDoc(doc(db, 'lists', currentCustomList.id), { items });
    setEditingItemId(null);
    setModal(null);
  };

  const handleDeleteListItem = async (itemId) => {
    if (!currentCustomList) return;
    const items = (currentCustomList.items || []).filter((i) => i.id !== itemId);
    await updateDoc(doc(db, 'lists', currentCustomList.id), { items });
  };

  const handleAddEditorByUsername = async (e) => {
    e.preventDefault();
    const clean = newEditorUsername.replace('@', '').trim().toLowerCase();
    if (!clean) return;
    const existing = members.find((m) => (m.username || '').toLowerCase() === clean && !m.id.startsWith('pre-'));
    if (existing) {
      await updateDoc(doc(db, 'members', existing.id), { role: 'editor' });
    } else {
      await setDoc(doc(db, 'members', `pre-${clean}`), {
        name: `@${clean}`,
        username: clean,
        role: 'editor',
        group: activeGroup,
        botStarted: false
      });
    }
    setNewEditorUsername('');
  };

  const handleSetMemberRole = async (memberId, newRole) => {
    await updateDoc(doc(db, 'members', memberId), { role: newRole });
  };

  const handleSetMemberGroup = async (memberId, newGroup) => {
    await updateDoc(doc(db, 'members', memberId), { group: newGroup });
  };

  // Дані для екрана "Сьогодні"
  const todayLessons = useMemo(() => {
    return semSchedule
      .filter((l) => Number(l.day) === Number(selectedDay) && (l.week === 'all' || l.week === weekParity))
      .sort((a, b) => a.time.localeCompare(b.time));
  }, [semSchedule, selectedDay, weekParity]);

  const { activeDeadlines, doneDeadlines } = useMemo(() => {
    const withDeadlines = semTasks
      .filter((t) => t.type !== 'lecture' && t.deadline)
      .sort((a, b) => new Date(a.deadline) - new Date(b.deadline));

    return {
      activeDeadlines: withDeadlines.filter((t) => !userProgress[t.id]?.done),
      doneDeadlines: withDeadlines.filter((t) => Boolean(userProgress[t.id]?.done))
    };
  }, [semTasks, userProgress]);

  const activeGroupLabel = GROUPS.find((g) => g.id === activeGroup)?.label || 'ЛК-52';
  const showBotBanner = currentMemberRecord && currentMemberRecord.botStarted === false;

  // Екран вибору групи при першому вході
  if (authReady && !activeGroup) {
    return (
      <div className="min-h-screen bg-[#0B0F19] text-gray-100 flex items-center justify-center p-5 font-sans">
        <div className="bg-[#131B2E] border border-gray-800 rounded-3xl p-6 w-full max-w-sm space-y-5 text-center">
          <div className="w-12 h-12 rounded-2xl bg-blue-600/20 border border-blue-500/30 text-blue-400 flex items-center justify-center mx-auto">
            <Sparkles size={24} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">Ласкаво просимо в LKFlow</h1>
            <p className="text-xs text-gray-400 mt-1.5">
              Обери свою академічну групу, щоб бачити актуальний розклад, дедлайни та отримувати сповіщення:
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {GROUPS.map((grp) => (
              <button
                key={grp.id}
                onClick={() => handleSelectInitialGroup(grp.id)}
                className="py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm transition shadow-lg shadow-blue-600/20"
              >
                {grp.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }
    return (
    <div className="min-h-screen bg-[#0B0F19] text-gray-100 pb-24 font-sans selection:bg-blue-500/30">
      {/* Шапка */}
      <header className="sticky top-0 z-30 bg-[#0B0F19]/90 backdrop-blur-md border-b border-gray-800/80 px-4 py-3">
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-bold text-lg tracking-tight text-white">LKFlow</span>
            <div className="flex bg-[#131B2E] border border-gray-800 rounded-lg p-0.5">
              {GROUPS.map((grp) => (
                <button
                  key={grp.id}
                  onClick={() => handleSwitchGroup(grp.id)}
                  className={`px-2 py-0.5 rounded-md text-xs font-semibold transition ${
                    activeGroup === grp.id ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  {grp.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-800/80 border border-gray-700 text-gray-300 font-medium">
              {effectiveRole === 'admin' ? 'Староста' : effectiveRole === 'editor' ? 'Редактор' : 'Студент'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {groupSemesters.length > 0 ? (
              <select
                value={activeSemesterId}
                onChange={(e) => {
                  setActiveSemesterId(e.target.value);
                  setSelectedSubjectId(null);
                  setWeekAutoSet(false);
                }}
                className="bg-[#131B2E] border border-gray-700/80 text-xs text-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-blue-500"
              >
                {groupSemesters.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            ) : (
              <span className="text-xs text-gray-500">Немає семестрів</span>
            )}
            {canEdit && (
              <button
                onClick={() => {
                  setSemForm({ name: '', startDate: '' });
                  setModal('addSemester');
                }}
                className="p-1.5 rounded-lg bg-[#131B2E] border border-gray-700/80 text-blue-400 hover:bg-gray-800"
                title="Додати семестр"
              >
                <Plus size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Режим предпросмотра для админа */}
        {realIsAdmin && (
          <div className="max-w-3xl mx-auto mt-2.5 pt-2 border-t border-gray-800/60 flex items-center justify-between text-xs">
            <span className="text-gray-400">Вигляд інтерфейсу:</span>
            <div className="flex bg-[#131B2E] p-0.5 rounded-lg border border-gray-800">
              {[
                { id: 'admin', label: 'Адмін' },
                { id: 'editor', label: 'Редактор' },
                { id: 'student', label: 'Студент' }
              ].map((r) => (
                <button
                  key={r.id}
                  onClick={() => setRolePreview(r.id)}
                  className={`px-2.5 py-1 rounded-md transition font-medium ${
                    rolePreview === r.id ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-4 space-y-5">
        {dbError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
            <AlertTriangle size={16} />
            <span>{dbError}</span>
          </div>
        )}

        {/* Плашка активации уведомлений в Telegram */}
        {showBotBanner && (
          <a
            href={`https://t.me/${BOT_USERNAME}?start=enable`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-blue-600/15 border border-blue-500/35 hover:bg-blue-600/20 transition"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-blue-600/25 text-blue-400">
                <Bell size={18} />
              </div>
              <div>
                <p className="text-xs font-semibold text-white">Увімкнути сповіщення в Telegram</p>
                <p className="text-[11px] text-gray-300 mt-0.5">
                  Натисни Start у @{BOT_USERNAME}, щоб отримувати нагадування про дедлайни за 7 днів
                </p>
              </div>
            </div>
            <ChevronRight size={18} className="text-blue-400 shrink-0" />
          </a>
        )}

        {!activeSemester && (
          <div className="bg-[#131B2E] border border-gray-800 rounded-2xl p-6 text-center space-y-3">
            <p className="text-gray-300 text-sm">Для групи {activeGroupLabel} ще не створено жодного семестру.</p>
            {canEdit && (
              <button
                onClick={() => setModal('addSemester')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium"
              >
                <Plus size={16} /> Створити семестр
              </button>
            )}
          </div>
        )}

        {/* ==================== 1. СЬОГОДНІ ==================== */}
        {activeTab === 'today' && activeSemester && (
          <div className="space-y-6">
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-white flex items-center gap-2">
                  <Calendar size={18} className="text-blue-400" />
                  <span>Пари на {DAYS_UA.find((d) => d.id === selectedDay)?.full.toLowerCase()}</span>
                </h2>
                <div className="flex bg-[#131B2E] p-0.5 rounded-lg border border-gray-800 text-xs">
                  <button
                    onClick={() => setWeekParity('1')}
                    className={`px-2.5 py-1 rounded-md transition ${
                      weekParity === '1' ? 'bg-blue-600 text-white font-medium' : 'text-gray-400'
                    }`}
                  >
                    1 тиждень
                  </button>
                  <button
                    onClick={() => setWeekParity('2')}
                    className={`px-2.5 py-1 rounded-md transition ${
                      weekParity === '2' ? 'bg-blue-600 text-white font-medium' : 'text-gray-400'
                    }`}
                  >
                    2 тиждень
                  </button>
                </div>
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {DAYS_UA.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => setSelectedDay(d.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition shrink-0 ${
                      selectedDay === d.id
                        ? 'bg-blue-600 text-white'
                        : 'bg-[#131B2E] text-gray-400 border border-gray-800/80 hover:text-gray-200'
                    }`}
                  >
                    {d.short}
                  </button>
                ))}
              </div>

              {todayLessons.length === 0 ? (
                <div className="bg-[#131B2E] border border-gray-800/80 rounded-2xl p-5 text-center text-sm text-gray-400">
                  На цей день пар немає
                </div>
              ) : (
                <div className="space-y-2.5">
                  {todayLessons.map((lesson) => {
                    const isElectiveSlot = Boolean(lesson.isElectiveSlot);
                    const myEl = isElectiveSlot ? myElectives[lesson.id] : null;
                    const subj = isElectiveSlot
                      ? myEl
                      : semSubjects.find((s) => s.id === lesson.subjectId);
                    const link = isElectiveSlot
                      ? myEl?.meetLink || lesson.meetLink
                      : lesson.meetLink || subj?.meetLink;

                    return (
                      <div
                        key={lesson.id}
                        className="bg-[#131B2E] border border-gray-800/90 rounded-2xl p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 text-xs text-gray-400">
                            <span className="font-mono text-blue-400 font-medium">{lesson.time}</span>
                            <span>•</span>
                            <span>{lesson.type}</span>
                            {isElectiveSlot && (
                              <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30 text-[10px]">
                                Вибіркова
                              </span>
                            )}
                          </div>
                          <div className="font-semibold text-sm text-white truncate">
                            {isElectiveSlot
                              ? myEl?.name || 'Вибіркова дисципліна (не налаштовано)'
                              : subj?.name || 'Предмет видалено'}
                          </div>
                          <div className="text-xs text-gray-400 truncate">
                            {subj?.teacher ? `${subj.teacher} • ` : ''}
                            {lesson.room}
                          </div>
                        </div>

                        {isElectiveSlot ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            {link && (
                              <a
                                href={link}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-300 hover:bg-blue-600/30 text-xs font-medium"
                              >
                                <span>Пара</span>
                                <ExternalLink size={13} />
                              </a>
                            )}
                            <button
                              onClick={() => {
                                setElectiveForm({
                                  slotId: lesson.id,
                                  name: myEl?.name || '',
                                  teacher: myEl?.teacher || '',
                                  meetLink: myEl?.meetLink || '',
                                  controlType: myEl?.controlType || 'credit'
                                });
                                setModal('editMyElective');
                              }}
                              className="p-2 rounded-xl bg-purple-500/15 border border-purple-500/30 text-purple-300 hover:bg-purple-500/25"
                              title="Налаштувати свою вибіркову"
                            >
                              <Pencil size={14} />
                            </button>
                          </div>
                        ) : link ? (
                          <a
                            href={link}
                            target="_blank"
                            rel="noreferrer"
                            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-300 hover:bg-blue-600/30 text-xs font-medium"
                          >
                            <span>Пара</span>
                            <ExternalLink size={13} />
                          </a>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Найближчі дедлайни */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white flex items-center gap-2">
                  <Clock size={18} className="text-amber-400" />
                  <span>Найближчі дедлайни ({activeDeadlines.length})</span>
                </h2>
              </div>

              {activeDeadlines.length === 0 ? (
                <div className="bg-[#131B2E] border border-gray-800/80 rounded-2xl p-5 text-center text-sm text-gray-400">
                  Усі завдання з дедлайнами виконано
                </div>
              ) : (
                <div className="space-y-2.5">
                  {activeDeadlines.map((task) => {
                    const subj = semSubjects.find((s) => s.id === task.subjectId);
                    const badge = getDeadlineBadge(task.deadline);
                    const state = userProgress[task.id] || { done: false, score: '' };

                    return (
                      <div
                        key={task.id}
                        className="bg-[#131B2E] border border-gray-800/90 rounded-2xl p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <button
                              onClick={() => toggleTaskDone(task.id)}
                              className="mt-0.5 text-gray-400 hover:text-emerald-400 transition shrink-0"
                            >
                              <Circle size={20} />
                            </button>
                            <div className="min-w-0">
                              <div className="text-xs text-blue-400 font-medium truncate">
                                {subj?.name || 'Предмет'}
                              </div>
                              <div className="text-sm font-semibold text-white break-words">
                                {task.title}
                              </div>
                            </div>
                          </div>
                          {badge && (
                            <span className={`shrink-0 text-[11px] px-2 py-0.5 rounded-lg border font-medium ${badge.color}`}>
                              {badge.text}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between pl-7 pt-1 border-t border-gray-800/60">
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-gray-400">Бал:</span>
                            <input
                              type="number"
                              step="0.5"
                              placeholder="0"
                              value={state.score}
                              onChange={(e) => updateTaskScore(task.id, e.target.value, task.maxScore)}
                              className="w-16 bg-[#0B0F19] border border-gray-700 rounded-lg px-2 py-1 text-xs text-white text-center focus:outline-none focus:border-blue-500"
                            />
                            <span className="text-xs text-gray-500">/ {task.maxScore}</span>
                          </div>
                          <button
                            onClick={() => {
                              if (subj) {
                                setSelectedSubjectId(subj.id);
                                setSubjectSection(task.type === 'lab' ? 'lab' : 'practice');
                                setActiveTab('subjects');
                              }
                            }}
                            className="text-xs text-gray-400 hover:text-white flex items-center gap-0.5"
                          >
                            <span>До предмета</span>
                            <ChevronRight size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {doneDeadlines.length > 0 && (
                <div className="pt-2">
                  <button
                    onClick={() => setShowDoneDeadlines(!showDoneDeadlines)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#131B2E]/60 border border-gray-800/80 text-xs text-gray-400 hover:text-gray-200"
                  >
                    <span>Виконані завдання ({doneDeadlines.length})</span>
                    <ChevronDown
                      size={16}
                      className={`transition-transform ${showDoneDeadlines ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {showDoneDeadlines && (
                    <div className="mt-2 space-y-2">
                      {doneDeadlines.map((task) => {
                        const subj = semSubjects.find((s) => s.id === task.subjectId);
                        const state = userProgress[task.id] || {};
                        return (
                          <div
                            key={task.id}
                            className="bg-[#131B2E]/40 border border-gray-800/60 rounded-xl p-3 flex items-center justify-between gap-2 opacity-75"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <button
                                onClick={() => toggleTaskDone(task.id)}
                                className="text-emerald-400 shrink-0"
                              >
                                <CheckCircle2 size={18} />
                              </button>
                              <div className="min-w-0">
                                <div className="text-[11px] text-gray-400 truncate">{subj?.name}</div>
                                <div className="text-xs text-gray-300 line-through truncate">{task.title}</div>
                              </div>
                            </div>
                            <span className="text-xs font-mono text-emerald-400 shrink-0">
                              {state.score !== '' && state.score !== undefined ? `${state.score}/${task.maxScore}` : 'Здано'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ==================== 2. ПРЕДМЕТИ ==================== */}
        {activeTab === 'subjects' && activeSemester && !selectedSubject && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Дисципліни ({semSubjects.length})</h2>
              {canEdit && (
                <button
                  onClick={() => {
                    setSubjForm({ name: '', teacher: '', meetLink: '', controlType: 'credit' });
                    setModal('addSubject');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
                >
                  <Plus size={15} /> Додати предмет
                </button>
              )}
            </div>

            {semSubjects.length === 0 ? (
              <div className="bg-[#131B2E] border border-gray-800 rounded-2xl p-6 text-center text-sm text-gray-400">
                Предметів ще немає. Додай першу дисципліну.
              </div>
            ) : (
              <div className="grid gap-3">
                {semSubjects.map((subj) => {
                  const stats = calcSubjectStats(subj);
                  const pct = Math.min(100, Math.round(stats.finalTotal));
                  return (
                    <div
                      key={subj.id}
                      onClick={() => {
                        setSelectedSubjectId(subj.id);
                        setSubjectSection('lab');
                      }}
                      className="bg-[#131B2E] border border-gray-800/90 hover:border-gray-700 rounded-2xl p-4 cursor-pointer transition space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-semibold text-base text-white">{subj.name}</h3>
                            {subj.isElective && (
                              <span className="text-[10px] px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-300 border border-purple-500/30">
                                Вибіркова
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-400 mt-0.5">{subj.teacher || 'Викладач не вказаний'}</p>
                        </div>
                        <span
                          className={`shrink-0 text-[11px] px-2.5 py-1 rounded-lg font-medium border ${
                            subj.controlType === 'exam'
                              ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                              : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          }`}
                        >
                          {subj.controlType === 'exam' ? 'Екзамен (50+50)' : 'Залік (100)'}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-gray-400">
                            Виконано робіт: <strong className="text-gray-200">{stats.doneCount}/{stats.totalCount}</strong>
                          </span>
                          <span className="font-semibold text-blue-400">
                            {stats.finalTotal} / 100 балів
                          </span>
                        </div>
                        <div className="w-full h-2 bg-[#0B0F19] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-blue-600 rounded-full transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ДЕТАЛЬНА КАРТКА ПРЕДМЕТА */}
        {activeTab === 'subjects' && selectedSubject && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <button
                onClick={() => setSelectedSubjectId(null)}
                className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-white"
              >
                <ChevronLeft size={16} /> Назад до предметів
              </button>

              {(canEdit || selectedSubject.isElective) && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setSubjForm({
                        name: selectedSubject.name,
                        teacher: selectedSubject.teacher || '',
                        meetLink: selectedSubject.meetLink || '',
                        controlType: selectedSubject.controlType || 'credit'
                      });
                      setModal('editSubject');
                    }}
                    className="p-2 rounded-xl bg-[#131B2E] border border-gray-800 text-gray-300 hover:text-white"
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    onClick={() =>
                      selectedSubject.isElective
                        ? handleDeleteMyElective(selectedSubject.slotId)
                        : handleDeleteSubject(selectedSubject.id)
                    }
                    className="p-2 rounded-xl bg-[#131B2E] border border-gray-800 text-rose-400 hover:bg-rose-500/10"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              )}
            </div>

            <div className="bg-[#131B2E] border border-gray-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-white">{selectedSubject.name}</h2>
                  <p className="text-xs text-gray-400 mt-0.5">{selectedSubject.teacher}</p>
                </div>
                {selectedSubject.meetLink && (
                  <a
                    href={selectedSubject.meetLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-medium"
                  >
                    <span>Підключитись</span>
                    <ExternalLink size={13} />
                  </a>
                )}
              </div>

              {(() => {
                const st = calcSubjectStats(selectedSubject);
                return (
                  <div className="pt-3 border-t border-gray-800/80 grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="bg-[#0B0F19] p-2.5 rounded-xl border border-gray-800/80">
                      <div className="text-gray-400">За роботи</div>
                      <div className="text-sm font-bold text-white mt-0.5">
                        {st.earnedTasks} <span className="text-gray-500 font-normal">/ {st.maxTasks}</span>
                      </div>
                    </div>

                    <div className="bg-[#0B0F19] p-2.5 rounded-xl border border-gray-800/80">
                      <div className="text-gray-400">Додаткові бали</div>
                      <input
                        type="number"
                        step="0.5"
                        placeholder="0"
                        value={userBonuses[selectedSubject.id] ?? ''}
                        onChange={(e) => updateBonusScore(selectedSubject.id, e.target.value)}
                        className="mt-0.5 w-full bg-transparent text-sm font-bold text-emerald-400 focus:outline-none"
                      />
                    </div>

                    {selectedSubject.controlType === 'exam' ? (
                      <div className="bg-[#0B0F19] p-2.5 rounded-xl border border-gray-800/80">
                        <div className="text-gray-400">Екзамен (до 50)</div>
                        <input
                          type="number"
                          step="0.5"
                          placeholder="0"
                          value={userExams[selectedSubject.id] ?? ''}
                          onChange={(e) => updateExamScore(selectedSubject.id, e.target.value)}
                          className="mt-0.5 w-full bg-transparent text-sm font-bold text-purple-400 focus:outline-none"
                        />
                      </div>
                    ) : (
                      <div className="bg-[#0B0F19] p-2.5 rounded-xl border border-gray-800/80">
                        <div className="text-gray-400">Підсумок</div>
                        <div className="text-sm font-bold text-blue-400 mt-0.5">{st.finalTotal} / 100</div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            <div className="grid grid-cols-4 gap-1.5 bg-[#131B2E] p-1 rounded-xl border border-gray-800 text-xs">
              {[
                { id: 'lab', label: 'Лаби', icon: FlaskConical },
                { id: 'practice', label: 'Практики', icon: FileText },
                { id: 'lecture', label: 'Лекції', icon: Presentation },
                { id: 'info', label: 'Інфо/РСО', icon: Info }
              ].map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setSubjectSection(tab.id)}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-lg font-medium transition ${
                      subjectSection === tab.id ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-gray-200'
                    }`}
                  >
                    <Icon size={14} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {subjectSection !== 'info' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-gray-400">
                    {subjectSection === 'lab'
                      ? 'Лабораторні роботи'
                      : subjectSection === 'practice'
                      ? 'Практичні / МКР / РГР'
                      : 'Конспекти та матеріали лекцій'}
                  </span>
                  {(canEdit || selectedSubject.isElective) && (
                    <button
                      onClick={() => {
                        setTaskForm({
                          type: subjectSection,
                          title: '',
                          description: '',
                          deadline: '',
                          maxScore: subjectSection === 'lecture' ? 0 : 10,
                          link: ''
                        });
                        setEditingItemId(null);
                        setModal('addTask');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
                    >
                      <Plus size={14} /> Додати
                    </button>
                  )}
                </div>

                {(() => {
                  const list = semTasks.filter(
                    (t) => t.subjectId === selectedSubject.id && t.type === subjectSection
                  );
                  if (list.length === 0) {
                    return (
                      <div className="bg-[#131B2E] border border-gray-800/80 rounded-2xl p-5 text-center text-xs text-gray-400">
                        У цьому розділі поки порожньо
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-2.5">
                      {list.map((task) => {
                        const st = userProgress[task.id] || { done: false, score: '' };
                        const badge = task.type !== 'lecture' ? getDeadlineBadge(task.deadline) : null;
                        const noteVal = localNotes[task.id] || '';

                        return (
                          <div
                            key={task.id}
                            className="bg-[#131B2E] border border-gray-800/90 rounded-2xl p-3.5 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2.5 min-w-0">
                                {task.type !== 'lecture' && (
                                  <button
                                    onClick={() => toggleTaskDone(task.id)}
                                    className={`mt-0.5 shrink-0 ${
                                      st.done ? 'text-emerald-400' : 'text-gray-400 hover:text-emerald-400'
                                    }`}
                                  >
                                    {st.done ? <CheckCircle2 size={20} /> : <Circle size={20} />}
                                  </button>
                                )}
                                <div className="min-w-0">
                                  <div className={`text-sm font-semibold ${st.done ? 'line-through text-gray-400' : 'text-white'}`}>
                                    {task.title}
                                  </div>
                                  {task.description && (
                                    <p className="text-xs text-gray-400 mt-1 whitespace-pre-line">{task.description}</p>
                                  )}
                                </div>
                              </div>

                              {(canEdit || selectedSubject.isElective) && (
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    onClick={() => {
                                      setTaskForm({
                                        type: task.type,
                                        title: task.title,
                                        description: task.description || '',
                                        deadline: task.deadline || '',
                                        maxScore: task.maxScore || 0,
                                        link: task.link || ''
                                      });
                                      setEditingItemId(task.id);
                                      setModal('editTask');
                                    }}
                                    className="p-1.5 text-gray-400 hover:text-white"
                                  >
                                    <Pencil size={14} />
                                  </button>
                                  <button
                                    onClick={() => deleteDoc(doc(db, 'tasks', task.id))}
                                    className="p-1.5 text-gray-400 hover:text-rose-400"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-800/60">
                              <div className="flex items-center gap-2">
                                {badge && (
                                  <span className={`text-[11px] px-2 py-0.5 rounded-lg border ${badge.color}`}>
                                    {badge.text}
                                  </span>
                                )}
                                {task.link && (
                                  <a
                                    href={task.link}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-xs text-blue-400 hover:underline"
                                  >
                                    <LinkIcon size={12} /> Матеріал
                                  </a>
                                )}
                              </div>

                              {task.type !== 'lecture' && (
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs text-gray-400">Бал:</span>
                                  <input
                                    type="number"
                                    step="0.5"
                                    placeholder="0"
                                    value={st.score}
                                    onChange={(e) => updateTaskScore(task.id, e.target.value, task.maxScore)}
                                    className="w-14 bg-[#0B0F19] border border-gray-700 rounded-lg px-2 py-1 text-xs text-white text-center focus:outline-none focus:border-blue-500"
                                  />
                                  <span className="text-xs text-gray-500">/ {task.maxScore}</span>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-2 bg-[#0B0F19]/80 border border-gray-800/80 rounded-xl px-2.5 py-1.5">
                              <StickyNote size={13} className="text-gray-500 shrink-0" />
                              <input
                                type="text"
                                placeholder="Особиста нотатка (твій варіант, коментар...)"
                                value={noteVal}
                                onChange={(e) =>
                                  setLocalNotes((prev) => ({ ...prev, [task.id]: e.target.value }))
                                }
                                className="w-full bg-transparent text-xs text-gray-300 placeholder-gray-600 focus:outline-none"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}

            {subjectSection === 'info' && (
              <div className="bg-[#131B2E] border border-gray-800 rounded-2xl p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">Інформація про курс та РСО</h3>
                  {(canEdit || selectedSubject.isElective) && (
                    <button
                      onClick={openEditSyllabus}
                      className="inline-flex items-center gap-1 text-xs text-blue-400 hover:underline"
                    >
                      <Pencil size={13} /> Редагувати
                    </button>
                  )}
                </div>

                {(() => {
                  const syl = selectedSubject.syllabus || {};
                  const hasContent = syl.description || syl.rso || syl.contacts || (syl.links && syl.links.length > 0);
                  if (!hasContent) {
                    return <p className="text-xs text-gray-400">Опис та правила оцінювання ще не заповнені.</p>;
                  }
                  return (
                    <div className="space-y-3 text-xs">
                      {syl.description && (
                        <div>
                          <div className="text-gray-400 font-medium mb-1">Про дисципліну:</div>
                          <p className="text-gray-200 whitespace-pre-line leading-relaxed">{syl.description}</p>
                        </div>
                      )}
                      {syl.rso && (
                        <div>
                          <div className="text-gray-400 font-medium mb-1">РСО (нарахування балів):</div>
                          <p className="text-gray-200 whitespace-pre-line leading-relaxed">{syl.rso}</p>
                        </div>
                      )}
                      {syl.contacts && (
                        <div>
                          <div className="text-gray-400 font-medium mb-1">Контакти викладача:</div>
                          <p className="text-gray-200 whitespace-pre-line">{syl.contacts}</p>
                        </div>
                      )}
                      {syl.links && syl.links.length > 0 && (
                        <div>
                          <div className="text-gray-400 font-medium mb-1.5">Корисні посилання:</div>
                          <div className="flex flex-wrap gap-2">
                            {syl.links.map((lk, idx) => (
                              <a
                                key={idx}
                                href={lk.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0B0F19] border border-gray-700 text-blue-400 hover:border-blue-500"
                              >
                                <ExternalLink size={12} />
                                <span>{lk.title}</span>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        )}

        {/* ==================== 3. РОЗКЛАД ==================== */}
        {activeTab === 'schedule' && activeSemester && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Розклад занять ({activeGroupLabel})</h2>
              {canEdit && (
                <button
                  onClick={() => {
                    setLessonForm({
                      day: selectedDay,
                      week: 'all',
                      time: '08:30 – 10:05',
                      subjectId: semSubjects.find((s) => !s.isElective)?.id || '',
                      type: 'Лекція',
                      room: 'Онлайн',
                      meetLink: '',
                      isElectiveSlot: false
                    });
                    setEditingItemId(null);
                    setModal('addLesson');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
                >
                  <Plus size={15} /> Додати пару
                </button>
              )}
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {DAYS_UA.map((d) => (
                <button
                  key={d.id}
                  onClick={() => setSelectedDay(d.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition shrink-0 ${
                    selectedDay === d.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-[#131B2E] text-gray-400 border border-gray-800/80'
                  }`}
                >
                  {d.full}
                </button>
              ))}
            </div>

            {(() => {
              const dayLessons = semSchedule
                .filter((l) => Number(l.day) === Number(selectedDay))
                .sort((a, b) => a.time.localeCompare(b.time));

              if (dayLessons.length === 0) {
                return (
                  <div className="bg-[#131B2E] border border-gray-800 rounded-2xl p-6 text-center text-sm text-gray-400">
                    Пар у цей день не заплановано
                  </div>
                );
              }

              return (
                <div className="space-y-2.5">
                  {dayLessons.map((lesson) => {
                    const isElectiveSlot = Boolean(lesson.isElectiveSlot);
                    const myEl = isElectiveSlot ? myElectives[lesson.id] : null;
                    const subj = isElectiveSlot
                      ? myEl
                      : semSubjects.find((s) => s.id === lesson.subjectId);
                    const link = isElectiveSlot
                      ? myEl?.meetLink || lesson.meetLink
                      : lesson.meetLink || subj?.meetLink;

                    return (
                      <div
                        key={lesson.id}
                        className="bg-[#131B2E] border border-gray-800/90 rounded-2xl p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono text-blue-400 font-semibold">{lesson.time}</span>
                            <span className="px-2 py-0.5 rounded-md bg-gray-800 text-gray-300 text-[11px]">
                              {lesson.week === 'all' ? 'Щотижня' : `${lesson.week} тиждень`}
                            </span>
                            <span className="text-gray-400">{lesson.type}</span>
                            {isElectiveSlot && (
                              <span className="px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-300 border border-purple-500/30 text-[11px]">
                                Вибіркова
                              </span>
                            )}
                          </div>
                          <div className="font-semibold text-sm text-white truncate">
                            {isElectiveSlot
                              ? myEl?.name || 'Вибіркова дисципліна (натисни олівець, щоб вказати свою)'
                              : subj?.name || 'Предмет видалено'}
                          </div>
                          <div className="text-xs text-gray-400 truncate">
                            {subj?.teacher ? `${subj.teacher} • ` : ''}
                            {lesson.room}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {link && (
                            <a
                              href={link}
                              target="_blank"
                              rel="noreferrer"
                              className="p-2 rounded-xl bg-blue-600/15 text-blue-400 hover:bg-blue-600/25"
                            >
                              <ExternalLink size={15} />
                            </a>
                          )}
                          {isElectiveSlot && (
                            <button
                              onClick={() => {
                                setElectiveForm({
                                  slotId: lesson.id,
                                  name: myEl?.name || '',
                                  teacher: myEl?.teacher || '',
                                  meetLink: myEl?.meetLink || '',
                                  controlType: myEl?.controlType || 'credit'
                                });
                                setModal('editMyElective');
                              }}
                              className="p-2 rounded-xl bg-purple-500/15 text-purple-300 hover:bg-purple-500/25"
                              title="Налаштувати свою вибіркову"
                            >
                              <Pencil size={14} />
                            </button>
                          )}
                          {canEdit && (
                            <>
                              <button
                                onClick={() => {
                                  setLessonForm({
                                    day: lesson.day,
                                    week: lesson.week,
                                    time: lesson.time,
                                    subjectId: lesson.subjectId || '',
                                    type: lesson.type,
                                    room: lesson.room || '',
                                    meetLink: lesson.meetLink || '',
                                    isElectiveSlot: Boolean(lesson.isElectiveSlot)
                                  });
                                  setEditingItemId(lesson.id);
                                  setModal('editLesson');
                                }}
                                className="p-2 rounded-xl bg-gray-800/80 text-gray-300 hover:text-white"
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                onClick={() => deleteDoc(doc(db, 'schedule', lesson.id))}
                                className="p-2 rounded-xl bg-gray-800/80 text-rose-400"
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        )}

        {/* ==================== 4. СПИСКИ ГРУПИ ==================== */}
        {activeTab === 'lists' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Списки групи {activeGroupLabel}</h2>
              {canEdit && (
                <button
                  onClick={() => {
                    setNewListTitle('');
                    setModal('addCustomList');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
                >
                  <Plus size={15} /> Новий список
                </button>
              )}
            </div>

            {groupLists.length === 0 ? (
              <div className="bg-[#131B2E] border border-gray-800 rounded-2xl p-6 text-center text-sm text-gray-400">
                Списків ще немає. Створи основний список групи або розбивку на варіанти.
              </div>
            ) : (
              <>
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {groupLists.map((lst) => (
                    <button
                      key={lst.id}
                      onClick={() => setActiveListId(lst.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-medium shrink-0 transition ${
                        activeListId === lst.id
                          ? 'bg-blue-600 text-white'
                          : 'bg-[#131B2E] text-gray-400 border border-gray-800'
                      }`}
                    >
                      {lst.title}
                    </button>
                  ))}
                </div>

                {currentCustomList && (
                  <div className="bg-[#131B2E] border border-gray-800 rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-sm text-white">
                        {currentCustomList.title} ({(currentCustomList.items || []).length})
                      </h3>
                      {canEdit && (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              setListItemForm({
                                number: String((currentCustomList.items || []).length + 1),
                                fullName: '',
                                extra: '',
                                tgUsername: ''
                              });
                              setEditingItemId(null);
                              setModal('addListItem');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600/20 text-blue-300 text-xs font-medium"
                          >
                            <Plus size={14} /> Додати рядок
                          </button>
                          <button
                            onClick={() => handleDeleteCustomList(currentCustomList.id)}
                            className="p-1.5 text-rose-400 hover:bg-rose-500/10 rounded-lg"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      )}
                    </div>

                    {(currentCustomList.items || []).length === 0 ? (
                      <p className="text-xs text-gray-400 py-3 text-center">Список порожній</p>
                    ) : (
                      <div className="divide-y divide-gray-800/80">
                        {(currentCustomList.items || []).map((item) => (
                          <div key={item.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-6 text-gray-500 font-mono shrink-0">{item.number}.</span>
                              <div className="min-w-0">
                                <div className="text-gray-100 font-medium truncate">{item.fullName}</div>
                                <div className="text-gray-400 flex items-center gap-2">
                                  {item.extra && <span>{item.extra}</span>}
                                  {item.tgUsername && (
                                    <a
                                      href={`https://t.me/${item.tgUsername}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-blue-400 hover:underline"
                                    >
                                      @{item.tgUsername}
                                    </a>
                                  )}
                                </div>
                              </div>
                            </div>

                            {canEdit && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  onClick={() => {
                                    setListItemForm({
                                      number: item.number || '',
                                      fullName: item.fullName || '',
                                      extra: item.extra || '',
                                      tgUsername: item.tgUsername || ''
                                    });
                                    setEditingItemId(item.id);
                                    setModal('editListItem');
                                  }}
                                  className="p-1.5 text-gray-400 hover:text-white"
                                >
                                  <Pencil size={13} />
                                </button>
                                <button
                                  onClick={() => handleDeleteListItem(item.id)}
                                  className="p-1.5 text-gray-400 hover:text-rose-400"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

                {/* ==================== 5. УСПІШНІСТЬ (АДМІН) ==================== */}
        {activeTab === 'grades' && isAdmin && activeSemester && (
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-white">Зведена успішність ({activeGroupLabel})</h2>

            <select
              value={adminGradeSubjectId}
              onChange={(e) => setAdminGradeSubjectId(e.target.value)}
              className="w-full bg-[#131B2E] border border-gray-800 rounded-xl px-3 py-2 text-xs text-gray-200 focus:outline-none focus:border-blue-500"
            >
              <option value="">Загальний рейтинг (обов'язкові + вибіркові)</option>
              <option value="__electives__">Тільки вибіркові дисципліни</option>
              {semSubjects
                .filter((s) => !s.isElective)
                .map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
            </select>

            <div className="bg-[#131B2E] border border-gray-800 rounded-2xl overflow-hidden">
              <div className="divide-y divide-gray-800/80">
                {members
                  .filter((m) => (m.group || 'lk52') === activeGroup && !m.id.startsWith('pre-'))
                  .map((m) => {
                    const pDoc = allProgress[m.id] || {};
                    const tMap = pDoc.tasks || {};
                    const bMap = pDoc.bonuses || {};
                    const eMap = pDoc.exams || {};
                    const regularSubjs = semSubjects.filter((s) => !s.isElective);

                    // Вибіркові дисципліни конкретного студента m у поточному семестрі
                    const studentElectives = Object.entries(m.electives || {})
                      .filter(
                        ([, val]) =>
                          val &&
                          val.semesterId === activeSemesterId &&
                          (val.group || 'lk52') === activeGroup
                      )
                      .map(([slotId, val]) => ({
                        id: `elective_${slotId}`,
                        slotId,
                        isElective: true,
                        name: val.name || 'Вибіркова дисципліна',
                        controlType: val.controlType || 'credit'
                      }));

                    // Підрахунок балів по предмету з урахуванням власника вибіркової
                    const calcStudentSubjStats = (subj) => {
                      const subjTasks = tasks.filter((t) => {
                        if (
                          t.semesterId !== activeSemesterId ||
                          (t.group || 'lk52') !== activeGroup ||
                          t.subjectId !== subj.id ||
                          t.type === 'lecture'
                        ) {
                          return false;
                        }
                        if (subj.isElective) {
                          return t.ownerId === m.id;
                        }
                        return true;
                      });

                      const earnedTasks = subjTasks.reduce((acc, t) => {
                        const s = tMap[t.id]?.score;
                        return acc + (s !== '' && s !== undefined && !Number.isNaN(Number(s)) ? Number(s) : 0);
                      }, 0);
                      const doneCount = subjTasks.filter((t) => tMap[t.id]?.done).length;
                      const bonus = Number(bMap[subj.id]) || 0;
                      const exam = Number(eMap[subj.id]) || 0;

                      if (subj.controlType === 'exam') {
                        const semesterTotal = Math.min(50, earnedTasks + bonus);
                        return {
                          doneCount,
                          totalCount: subjTasks.length,
                          finalTotal: Math.min(100, semesterTotal + exam)
                        };
                      }
                      return {
                        doneCount,
                        totalCount: subjTasks.length,
                        finalTotal: Math.min(100, earnedTasks + bonus)
                      };
                    };

                    let scoreText = '0';
                    let subText = '';

                    if (adminGradeSubjectId === '__electives__') {
                      if (studentElectives.length === 0) {
                        scoreText = '—';
                        subText = 'Вибіркову ще не налаштовано';
                      } else {
                        let elSum = 0;
                        const names = [];
                        studentElectives.forEach((el) => {
                          const st = calcStudentSubjStats(el);
                          elSum += st.finalTotal;
                          names.push(`${el.name}: ${st.finalTotal}`);
                        });
                        scoreText = `${elSum} б.`;
                        subText = names.join(' • ');
                      }
                    } else if (adminGradeSubjectId) {
                      const subj = regularSubjs.find((s) => s.id === adminGradeSubjectId);
                      if (subj) {
                        const st = calcStudentSubjStats(subj);
                        scoreText = `${st.finalTotal} / 100`;
                        subText = `Здано робіт: ${st.doneCount}/${st.totalCount}`;
                      }
                    } else {
                      const allStudentSubjs = [...regularSubjs, ...studentElectives];
                      let sum = 0;
                      allStudentSubjs.forEach((s) => {
                        sum += calcStudentSubjStats(s).finalTotal;
                      });
                      const avg = allStudentSubjs.length ? (sum / allStudentSubjs.length).toFixed(2) : '0';
                      const elNote = studentElectives.length > 0
                        ? ` (з вибірк.: ${studentElectives.map((e) => e.name).join(', ')})`
                        : '';
                      scoreText = `Середній: ${avg}`;
                      subText = `Сума: ${sum} (${allStudentSubjs.length} предм.)${elNote}`;
                    }

                    return (
                      <div key={m.id} className="p-3.5 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">{m.name}</div>
                          <div className="text-gray-400 mt-0.5 break-words">
                            {m.username ? `@${m.username} • ` : ''}
                            {subText}
                          </div>
                        </div>
                        <div className="font-mono font-bold text-blue-400 text-sm shrink-0">{scoreText}</div>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        )}

        {/* ==================== 6. ДОСТУП (АДМІН) ==================== */}
        {activeTab === 'members' && isAdmin && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Керування доступом</h2>
              <span className="text-xs text-gray-400">Всього в базі: {members.length}</span>
            </div>

            <form onSubmit={handleAddEditorByUsername} className="bg-[#131B2E] border border-gray-800 rounded-2xl p-3.5 space-y-2.5">
              <div className="text-xs text-gray-300 font-medium">Видати права редактора по Telegram @username</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="@username нового редактора"
                  value={newEditorUsername}
                  onChange={(e) => setNewEditorUsername(e.target.value)}
                  className="flex-1 bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
                >
                  Додати
                </button>
              </div>
            </form>

            <div className="space-y-2">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                <input
                  type="text"
                  placeholder="Пошук за ім'ям або @username..."
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  className="w-full bg-[#131B2E] border border-gray-800 rounded-xl pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex gap-1.5 text-xs">
                {[
                  { id: 'all', label: `Усі (${members.length})` },
                  { id: 'editor', label: `Редактори (${members.filter((m) => m.role === 'editor').length})` },
                  { id: 'student', label: `Студенти (${members.filter((m) => !m.role || m.role === 'student').length})` }
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setMemberRoleFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl font-medium transition ${
                      memberRoleFilter === f.id
                        ? 'bg-blue-600 text-white'
                        : 'bg-[#131B2E] text-gray-400 border border-gray-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#131B2E] border border-gray-800 rounded-2xl divide-y divide-gray-800/80">
              {filteredMembers.length === 0 ? (
                <div className="p-4 text-center text-xs text-gray-400">Нікого не знайдено</div>
              ) : (
                filteredMembers.map((m) => {
                  const isRootUser = ROOT_ADMIN_USERNAMES.includes((m.username || '').toLowerCase());
                  const mGroup = m.group || 'lk52';
                  return (
                    <div key={m.id} className="p-3.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate flex items-center gap-1.5">
                          <span>{m.name}</span>
                          {m.botStarted && (
                            <span title="Сповіщення в боті увімкнено" className="text-emerald-400">
                              <Bell size={12} />
                            </span>
                          )}
                        </div>
                        <div className="text-gray-400 truncate mt-0.5">
                          {m.username ? `@${m.username}` : `ID: ${m.id}`} •{' '}
                          <span className="text-blue-400 font-medium">{m.role || 'student'}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <select
                          value={mGroup}
                          onChange={(e) => handleSetMemberGroup(m.id, e.target.value)}
                          className="bg-[#0B0F19] border border-gray-700 rounded-lg px-2 py-1 text-[11px] text-gray-200 focus:outline-none"
                        >
                          {GROUPS.map((g) => (
                            <option key={g.id} value={g.id}>{g.label}</option>
                          ))}
                        </select>

                        {isRootUser ? (
                          <span className="px-2 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30 font-medium">
                            Адмін
                          </span>
                        ) : m.role === 'editor' ? (
                          <button
                            onClick={() => handleSetMemberRole(m.id, 'student')}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25"
                          >
                            Зняти
                          </button>
                        ) : (
                          <button
                            onClick={() => handleSetMemberRole(m.id, 'editor')}
                            className="px-2.5 py-1 rounded-lg bg-blue-600/20 text-blue-300 border border-blue-500/30 hover:bg-blue-600/30"
                          >
                            Редактор
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </main>

      {/* ==================== НИЖНЯ НАВІГАЦІЯ ==================== */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-[#0B0F19]/95 backdrop-blur-md border-t border-gray-800/90 px-2 py-1.5">
        <div className="max-w-3xl mx-auto flex items-center justify-around">
          {[
            { id: 'today', label: 'Сьогодні', icon: Clock },
            { id: 'subjects', label: 'Предмети', icon: BookOpen },
            { id: 'schedule', label: 'Розклад', icon: Calendar },
            { id: 'lists', label: 'Списки', icon: ListChecks },
            ...(isAdmin
              ? [
                  { id: 'grades', label: 'Бали', icon: BarChart3 },
                  { id: 'members', label: 'Доступ', icon: Users }
                ]
              : [])
          ].map((nav) => {
            const Icon = nav.icon;
            const active = activeTab === nav.id;
            return (
              <button
                key={nav.id}
                onClick={() => {
                  setActiveTab(nav.id);
                  if (nav.id !== 'subjects') setSelectedSubjectId(null);
                }}
                className={`flex flex-col items-center gap-1 py-1 px-2.5 rounded-xl transition ${
                  active ? 'text-blue-400' : 'text-gray-500 hover:text-gray-300'
                }`}
              >
                <Icon size={20} />
                <span className="text-[10px] font-medium">{nav.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* ==================== МОДАЛЬНІ ВІКНА ==================== */}
      {modal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
          <div className="bg-[#131B2E] border border-gray-800 rounded-2xl w-full max-w-md p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-base text-white">
                {modal === 'addSemester' && `Новий семестр (${activeGroupLabel})`}
                {(modal === 'addSubject' || modal === 'editSubject') && (modal === 'addSubject' ? 'Новий предмет' : 'Редагувати предмет')}
                {(modal === 'addTask' || modal === 'editTask') && (modal === 'addTask' ? 'Нове завдання / матеріал' : 'Редагувати')}
                {(modal === 'addLesson' || modal === 'editLesson') && (modal === 'addLesson' ? 'Додати пару в розклад' : 'Редагувати пару')}
                {modal === 'editMyElective' && 'Моя вибіркова дисципліна'}
                {modal === 'editSyllabus' && 'Інформація про курс та РСО'}
                {modal === 'addCustomList' && 'Новий список'}
                {(modal === 'addListItem' || modal === 'editListItem') && 'Запис у списку'}
              </h3>
              <button onClick={() => setModal(null)} className="text-gray-400 hover:text-white">
                <X size={20} />
              </button>
            </div>

            {modal === 'addSemester' && (
              <form onSubmit={handleSaveSemester} className="space-y-3 text-xs">
                <div>
                  <label className="text-gray-400 block mb-1">Назва семестру *</label>
                  <input
                    required
                    placeholder="Наприклад: 4 семестр (Весна 2027)"
                    value={semForm.name}
                    onChange={(e) => setSemForm({ ...semForm, name: e.target.value })}
                    className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">Дата початку (понеділок 1-го тижня)</label>
                  <input
                    type="date"
                    value={semForm.startDate}
                    onChange={(e) => setSemForm({ ...semForm, startDate: e.target.value })}
                    className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <button type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-medium">
                  Створити
                </button>
              </form>
            )}

            {(modal === 'addSubject' || modal === 'editSubject') && (
              <form onSubmit={handleSaveSubject} className="space-y-3 text-xs">
                <div>
                  <label className="text-gray-400 block mb-1">Назва предмета *</label>
                  <input
                    required
                    placeholder="Наприклад: Бази даних"
                    value={subjForm.name}
                    onChange={(e) => setSubjForm({ ...subjForm, name: e.target.value })}
                    className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">ПІБ викладача</label>
                  <input
                    placeholder="Іваненко І.І."
                    value={subjForm.teacher}
                    onChange={(e) => setSubjForm({ ...subjForm, teacher: e.target.value })}
                    className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">Посилання на конференцію (Zoom / Meet)</label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={subjForm.meetLink}
                    onChange={(e) => setSubjForm({ ...subjForm, meetLink: e.target.value })}
                    className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">Форма контролю</label>
                  <select
                    value={subjForm.controlType}
                    onChange={(e) => setSubjForm({ ...subjForm, controlType: e.target.value })}
                    className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="credit">Залік (100 балів за семестр)</option>
                    <option value="exam">Екзамен (50 семестр + 50 екзамен)</option>
                  </select>
                </div>
                <button type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-medium">
                  Зберегти
                </button>
              </form>
            )}

            {(modal === 'addTask' || modal === 'editTask') && (
              <form onSubmit={handleSaveTask} className="space-y-3 text-xs">
                <div>
                  <label className="text-gray-400 block mb-1">Тип запису</label>
                  <select
                    value={taskForm.type}
                    onChange={(e) => setTaskForm({ ...taskForm, type: e.target.value })}
                    className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="lab">Лабораторна робота</option>
                    <option value="practice">Практична / МКР / РГР</option>
                    <option value="lecture">Лекція / Матеріал</option>
                  </select>
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">Назва *</label>
                  <input
                    required
                    placeholder="Наприклад: Лабораторна робота №1"
                    value={taskForm.title}
                    onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                    className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">Опис / вимоги</label>
                  <textarea
                    rows={3}
                    placeholder="Що потрібно зробити..."
                    value={taskForm.description}
                    onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                    className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                {taskForm.type !== 'lecture' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-gray-400 block mb-1">Дедлайн</label>
                      <input
                        type="date"
                        value={taskForm.deadline}
                        onChange={(e) => setTaskForm({ ...taskForm, deadline: e.target.value })}
                        className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-gray-400 block mb-1">Макс. бал</label>
                      <input
                        type="number"
                        step="0.5"
                        value={taskForm.maxScore}
                        onChange={(e) => setTaskForm({ ...taskForm, maxScore: e.target.value })}
                        className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                      />
                    </div>
                  </div>
                )}
                <div>
                  <label className="text-gray-400 block mb-1">Посилання на методичку / файл</label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={taskForm.link}
                    onChange={(e) => setTaskForm({ ...taskForm, link: e.target.value })}
                    className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <button type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-medium">
                  Зберегти
                </button>
              </form>
            )}

            {(modal === 'addLesson' || modal === 'editLesson') && (
              <form onSubmit={handleSaveLesson} className="space-y-3 text-xs">
                <label className="flex items-center gap-2 p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lessonForm.isElectiveSlot}
                    onChange={(e) => setLessonForm({ ...lessonForm, isElectiveSlot: e.target.checked })}
                    className="rounded accent-purple-500"
                  />
                  <span>Це слот під вибіркову дисципліну (кожен студент заповнює під себе)</span>
                </label>

                {!lessonForm.isElectiveSlot && (
                  <div>
                    <label className="text-gray-400 block mb-1">Предмет *</label>
                    <select
                      required
                      value={lessonForm.subjectId}
                      onChange={(e) => setLessonForm({ ...lessonForm, subjectId: e.target.value })}
                      className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                    >
                      <option value="">Оберіть предмет</option>
                      {semSubjects
                        .filter((s) => !s.isElective)
                        .map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-gray-400 block mb-1">День тижня</label>
                    <select
                      value={lessonForm.day}
                      onChange={(e) => setLessonForm({ ...lessonForm, day: Number(e.target.value) })}
                      className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                    >
                      {DAYS_UA.map((d) => (
                        <option key={d.id} value={d.id}>{d.full}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-gray-400 block mb-1">Тиждень</label>
                    <select
                      value={lessonForm.week}
                      onChange={(e) => setLessonForm({ ...lessonForm, week: e.target.value })}
                      className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                    >
                      <option value="all">Щотижня</option>
                      <option value="1">1-й тиждень</option>
                      <option value="2">2-й тиждень</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-gray-400 block mb-1">Час пари</label>
                    <input
                      placeholder="08:30 – 10:05"
                      value={lessonForm.time}
                      onChange={(e) => setLessonForm({ ...lessonForm, time: e.target.value })}
                      className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-gray-400 block mb-1">Тип пари</label>
                    <select
                      value={lessonForm.type}
                      onChange={(e) => setLessonForm({ ...lessonForm, type: e.target.value })}
                      className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                    >
                      <option value="Лекція">Лекція</option>
                      <option value="Практика">Практика</option>
                      <option value="Лабораторна">Лабораторна</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-gray-400 block mb-1">Аудиторія / Формат</label>
                    <input
                      placeholder="Онлайн"
                      value={lessonForm.room}
                      onChange={(e) => setLessonForm({ ...lessonForm, room: e.target.value })}
                      className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-gray-400 block mb-1">Посилання (опційно)</label>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={lessonForm.meetLink}
                      onChange={(e) => setLessonForm({ ...lessonForm, meetLink: e.target.value })}
                      className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                </div>
                <button type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-medium">
                  Зберегти
                </button>
              </form>
            )}

            {modal === 'editMyElective' && (
              <form onSubmit={handleSaveMyElective} className="space-y-3 text-xs">
                <p className="text-gray-400">
                  Вкажи дані своєї вибіркової дисципліни — вони збережуться у твоєму профілі та з'являться в розділі «Предмети».
                </p>
                <div>
                  <label className="text-gray-400 block mb-1">Назва твоєї вибіркової *</label>
                  <input
                    required
                    placeholder="Наприклад: Веб-дизайн / Психологія"
                    value={electiveForm.name}
                    onChange={(e) => setElectiveForm({ ...electiveForm, name: e.target.value })}
                    className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">ПІБ викладача</label>
                  <input
                    placeholder="Петренко П.П."
                    value={electiveForm.teacher}
                    onChange={(e) => setElectiveForm({ ...electiveForm, teacher: e.target.value })}
                    className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">Посилання на пару (Zoom / Meet)</label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={electiveForm.meetLink}
                    onChange={(e) => setElectiveForm({ ...electiveForm, meetLink: e.target.value })}
                    className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">Форма контролю</label>
                  <select
                    value={electiveForm.controlType}
                    onChange={(e) => setElectiveForm({ ...electiveForm, controlType: e.target.value })}
                    className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="credit">Залік (100 балів)</option>
                    <option value="exam">Екзамен (50 + 50)</option>
                  </select>
                </div>
                <button type="submit" className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-medium">
                  Зберегти мою вибіркову
                </button>
              </form>
            )}

            {modal === 'editSyllabus' && (
              <form onSubmit={handleSaveSyllabus} className="space-y-3 text-xs">
                <div>
                  <label className="text-gray-400 block mb-1">Опис дисципліни</label>
                  <textarea
                    rows={2}
                    value={syllabusForm.description}
                    onChange={(e) => setSyllabusForm({ ...syllabusForm, description: e.target.value })}
                    className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">РСО (правила нарахування балів)</label>
                  <textarea
                    rows={3}
                    value={syllabusForm.rso}
                    onChange={(e) => setSyllabusForm({ ...syllabusForm, rso: e.target.value })}
                    className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">Контакти викладача</label>
                  <input
                    value={syllabusForm.contacts}
                    onChange={(e) => setSyllabusForm({ ...syllabusForm, contacts: e.target.value })}
                    className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div className="space-y-2 pt-2 border-t border-gray-800">
                  <div className="text-gray-400">Корисні посилання (Силабус, Moodle, Telegram-чат):</div>
                  {syllabusForm.links.map((lk, idx) => (
                    <div key={idx} className="flex items-center justify-between bg-[#0B0F19] px-2.5 py-1.5 rounded-lg">
                      <span className="truncate">{lk.title}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSyllabusForm({
                            ...syllabusForm,
                            links: syllabusForm.links.filter((_, i) => i !== idx)
                          })
                        }
                        className="text-rose-400"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                  <div className="flex gap-1.5">
                    <input
                      placeholder="Назва"
                      value={syllabusForm.linkTitle}
                      onChange={(e) => setSyllabusForm({ ...syllabusForm, linkTitle: e.target.value })}
                      className="w-1/3 bg-[#0B0F19] border border-gray-700 rounded-lg px-2 py-1.5 text-white"
                    />
                    <input
                      placeholder="https://..."
                      value={syllabusForm.linkUrl}
                      onChange={(e) => setSyllabusForm({ ...syllabusForm, linkUrl: e.target.value })}
                      className="flex-1 bg-[#0B0F19] border border-gray-700 rounded-lg px-2 py-1.5 text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (syllabusForm.linkTitle && syllabusForm.linkUrl) {
                          setSyllabusForm({
                            ...syllabusForm,
                            links: [...syllabusForm.links, { title: syllabusForm.linkTitle, url: syllabusForm.linkUrl }],
                            linkTitle: '',
                            linkUrl: ''
                          });
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-gray-700 text-white"
                    >
                      +
                    </button>
                  </div>
                </div>
                <button type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-medium">
                  Зберегти
                </button>
              </form>
            )}

            {modal === 'addCustomList' && (
              <form onSubmit={handleCreateCustomList} className="space-y-3 text-xs">
                <div>
                  <label className="text-gray-400 block mb-1">Назва списку *</label>
                  <input
                    required
                    placeholder="Наприклад: Основний список групи / Підгрупи"
                    value={newListTitle}
                    onChange={(e) => setNewListTitle(e.target.value)}
                    className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <button type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-medium">
                  Створити
                </button>
              </form>
            )}

            {(modal === 'addListItem' || modal === 'editListItem') && (
              <form onSubmit={handleSaveListItem} className="space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-gray-400 block mb-1">№</label>
                    <input
                      value={listItemForm.number}
                      onChange={(e) => setListItemForm({ ...listItemForm, number: e.target.value })}
                      className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-gray-400 block mb-1">ПІБ студента *</label>
                    <input
                      required
                      value={listItemForm.fullName}
                      onChange={(e) => setListItemForm({ ...listItemForm, fullName: e.target.value })}
                      className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-gray-400 block mb-1">Примітка / Варіант</label>
                    <input
                      placeholder="Варіант 13"
                      value={listItemForm.extra}
                      onChange={(e) => setListItemForm({ ...listItemForm, extra: e.target.value })}
                      className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-gray-400 block mb-1">Telegram @username</label>
                    <input
                      placeholder="username"
                      value={listItemForm.tgUsername}
                      onChange={(e) => setListItemForm({ ...listItemForm, tgUsername: e.target.value })}
                      className="w-full bg-[#0B0F19] border border-gray-700 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                </div>
                <button type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-medium">
                  Зберегти
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
