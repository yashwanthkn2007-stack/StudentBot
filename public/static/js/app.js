/**
 * StudentBot — Personalized Student Companion & Chat Controller
 * Includes `studentData` localStorage store, `student_context` injection,
 * 6-tab My Dashboard drawer (Overview, Attendance, CGPA, Exams & Tasks, Focus, Profile),
 * first-run onboarding modal, quick-action chips, SSE streaming, Markdown, and Voice.
 */
(function () {
    "use strict";

    const THEME_KEY = "studentbot-theme";
    const SIDEBAR_PINNED_KEY = "studentbot-sidebar-pinned";
    const CHATS_KEY = "studentbot-chats";
    const ACTIVE_SESSION_KEY = "studentbot-session-id";
    const FEEDBACK_KEY = "studentbot-feedback";
    const STUDENT_DATA_KEY = "studentbot-data";
    const MAX_ATTACHMENT_BYTES = 300 * 1024;
    const MAX_PDF_BYTES = 10 * 1024 * 1024;
    const MAX_PDF_PAGES = 100;
    const MAX_NOTE_CHARS = 200_000;
    const MAX_STUDENT_DATA_BYTES = 1_500_000;
    const MAX_NOTES_CONTEXT_CHARS = 30_000;
    const PDF_WORKER_URL = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
    const LEITNER_INTERVALS_DAYS = [1, 2, 4, 7, 14];
    const SCROLL_THRESHOLD_PX = 80;
    const RING_CIRCUMFERENCE = 2 * Math.PI * 50;

    const root = document.documentElement;
    const sidebar = document.getElementById("sidebar");
    const sidebarBackdrop = document.getElementById("sidebarBackdrop");
    const menuToggleBtn = document.getElementById("menuToggleBtn");
    const sidebarCloseBtn = document.getElementById("sidebarCloseBtn");
    const sidebarPinBtn = document.getElementById("sidebarPinBtn");
    const sidebarSearchBtn = document.getElementById("sidebarSearchBtn");

    const themeToggleBtns = document.querySelectorAll("[data-theme-toggle]");
    const themeLabel = document.getElementById("themeLabel");
    const modelPillText = document.getElementById("modelPillText");

    const ttsToggleBtn = document.getElementById("ttsToggleBtn");
    const ttsMenuState = document.getElementById("ttsMenuState");
    const topThemeLabel = document.getElementById("topThemeLabel");
    const topbarMoreWrap = document.getElementById("topbarMoreWrap");
    const exportMenuBtn = document.getElementById("topbarMoreBtn");
    const exportMenu = document.getElementById("topbarMoreMenu");

    const chatSearchInput = document.getElementById("chatSearchInput");
    const navItems = document.querySelectorAll(".nav-item");
    const historyList = document.getElementById("historyList");
    const historyEmpty = document.getElementById("historyEmpty");
    const newChatBtn = document.getElementById("newChatBtn");
    const clearHistoryBtn = document.getElementById("clearHistoryBtn");
    const suggestionCards = document.querySelectorAll(".suggestion-card");
    const quickActionChips = document.querySelectorAll(".quick-action-chip");
    const quickQuizChip = document.getElementById("quickQuizChip");

    const mainContent = document.getElementById("mainContent");
    const welcomeView = document.getElementById("welcomeView");
    const chatThread = document.getElementById("chatThread");

    const composerToolsWrap = document.getElementById("composerToolsWrap");
    const composerToolsBtn = document.getElementById("composerToolsBtn");
    const composerToolsPopover = document.getElementById("composerToolsPopover");
    const toolsPopoverBackdrop = document.getElementById("toolsPopoverBackdrop");
    const composerActiveChips = document.getElementById("composerActiveChips");
    const modeActiveChip = document.getElementById("modeActiveChip");
    const modeActiveLabel = document.getElementById("modeActiveLabel");
    const clearModeChipBtn = document.getElementById("clearModeChipBtn");
    const modeSelector = document.getElementById("modeSelector");
    const chatNotesMenu = document.getElementById("chatNotesMenu");
    const notesActiveChip = document.getElementById("notesActiveChip");
    const notesActiveLabel = document.getElementById("notesActiveLabel");
    const clearNotesChipBtn = document.getElementById("clearNotesChipBtn");
    const attachmentChip = document.getElementById("attachmentChip");
    const attachmentName = document.getElementById("attachmentName");
    const removeAttachmentBtn = document.getElementById("removeAttachmentBtn");

    const chatForm = document.getElementById("chatForm");
    const fileInput = document.getElementById("fileInput");
    const messageInput = document.getElementById("messageInput");
    const attachBtn = document.getElementById("attachBtn");
    const micBtn = document.getElementById("micBtn");
    const sendBtn = document.getElementById("sendBtn");
    const stopGenBtn = document.getElementById("stopGenBtn");
    const scrollBottomBtn = document.getElementById("scrollBottomBtn");

    const uiToast = document.getElementById("uiToast");
    const toastMessage = document.getElementById("toastMessage");
    const toastRetryBtn = document.getElementById("toastRetryBtn");

    // My Dashboard Drawer DOM
    const dashboardOverlay = document.getElementById("studyToolsOverlay");
    const dashboardPanel = document.getElementById("studyToolsPanel");
    const dashboardCloseBtn = document.getElementById("studyToolsCloseBtn");
    const dashboardTabsBar = document.querySelector(".dashboard-tabs");
    const toolTabs = document.querySelectorAll("[data-tool-tab]");
    const toolPanes = {
        overview: document.getElementById("toolOverview"),
        notes: document.getElementById("toolNotes"),
        quiz: document.getElementById("toolQuiz"),
        flashcards: document.getElementById("toolFlashcards"),
        attendance: document.getElementById("toolAttendance"),
        cgpa: document.getElementById("toolCgpa"),
        examsTasks: document.getElementById("toolExamsTasks"),
        focus: document.getElementById("toolFocus"),
        profile: document.getElementById("toolProfile"),
    };

    // Overview DOM
    const dashGreeting = document.getElementById("dashGreeting");
    const dashSubGreeting = document.getElementById("dashSubGreeting");
    const statAttendance = document.getElementById("statAttendance");
    const statAttendanceSub = document.getElementById("statAttendanceSub");
    const statAttendanceLink = document.getElementById("statAttendanceLink");
    const statCgpa = document.getElementById("statCgpa");
    const statCgpaSub = document.getElementById("statCgpaSub");
    const statCgpaLink = document.getElementById("statCgpaLink");
    const statNextExam = document.getElementById("statNextExam");
    const statNextExamSub = document.getElementById("statNextExamSub");
    const statNextExamLink = document.getElementById("statNextExamLink");
    const statFocusToday = document.getElementById("statFocusToday");
    const statFocusStreak = document.getElementById("statFocusStreak");
    const dashTodayTasks = document.getElementById("dashTodayTasks");
    const dashTasksEmpty = document.getElementById("dashTasksEmpty");
    const dashWeekTotal = document.getElementById("dashWeekTotal");
    const dashFocusChart = document.getElementById("dashFocusChart");
    const dashFocusEmpty = document.getElementById("dashFocusEmpty");
    const statDueCards = document.getElementById("statDueCards");
    const statDueCardsSub = document.getElementById("statDueCardsSub");
    const overviewWeakTopicsCard = document.getElementById("overviewWeakTopicsCard");
    const overviewWeakTopicsList = document.getElementById("overviewWeakTopicsList");

    // Notes DOM
    const notesStorageMeter = document.getElementById("notesStorageMeter");
    const notesStorageBar = document.getElementById("notesStorageBar");
    const chatWithNotesBtn = document.getElementById("chatWithNotesBtn");
    const addNoteForm = document.getElementById("addNoteForm");
    const noteSubjectSelect = document.getElementById("noteSubjectSelect");
    const noteTitleInput = document.getElementById("noteTitleInput");
    const noteContentInput = document.getElementById("noteContentInput");
    const noteFileInput = document.getElementById("noteFileInput");
    const noteLoadFileBtn = document.getElementById("noteLoadFileBtn");
    const notesDropZone = document.getElementById("notesDropZone");
    const notesPdfProgress = document.getElementById("notesPdfProgress");
    const notesList = document.getElementById("notesList");
    const notesEmpty = document.getElementById("notesEmpty");

    // Quiz DOM
    const quizGenerateForm = document.getElementById("quizGenerateForm");
    const quizSubjectSelect = document.getElementById("quizSubjectSelect");
    const quizCountInput = document.getElementById("quizCountInput");
    const quizDifficultySelect = document.getElementById("quizDifficultySelect");
    const quizGenerateBtn = document.getElementById("quizGenerateBtn");
    const quizRunnerCard = document.getElementById("quizRunnerCard");
    const quizProgressLabel = document.getElementById("quizProgressLabel");
    const quizTopicBadge = document.getElementById("quizTopicBadge");
    const quizQuestionText = document.getElementById("quizQuestionText");
    const quizOptionsList = document.getElementById("quizOptionsList");
    const quizExplanation = document.getElementById("quizExplanation");
    const quizNextBtn = document.getElementById("quizNextBtn");
    const quizSummaryCard = document.getElementById("quizSummaryCard");
    const quizFinalScore = document.getElementById("quizFinalScore");
    const quizWeakTopics = document.getElementById("quizWeakTopics");
    const quizResetViewBtn = document.getElementById("quizResetViewBtn");
    const quizHistorySection = document.getElementById("quizHistorySection");
    const quizHistoryList = document.getElementById("quizHistoryList");
    const quizHistoryEmpty = document.getElementById("quizHistoryEmpty");

    // Flashcards DOM
    const fcGenerateForm = document.getElementById("fcGenerateForm");
    const fcSubjectSelect = document.getElementById("fcSubjectSelect");
    const fcCountInput = document.getElementById("fcCountInput");
    const fcGenerateBtn = document.getElementById("fcGenerateBtn");
    const fcDueCountLabel = document.getElementById("fcDueCountLabel");
    const fcStage = document.getElementById("fcStage");
    const fcBoxBadge = document.getElementById("fcBoxBadge");
    const fcTopicLabel = document.getElementById("fcTopicLabel");
    const fcFlipCardBtn = document.getElementById("fcFlipCardBtn");
    const fcSideLabel = document.getElementById("fcSideLabel");
    const fcCardText = document.getElementById("fcCardText");
    const fcFlipHint = document.getElementById("fcFlipHint");
    const fcAgainBtn = document.getElementById("fcAgainBtn");
    const fcGotItBtn = document.getElementById("fcGotItBtn");
    const fcEmptyState = document.getElementById("fcEmptyState");

    // Attendance DOM
    const addSubjectForm = document.getElementById("addSubjectForm");
    const attSubjNameInput = document.getElementById("attSubjNameInput");
    const attSubjCreditsInput = document.getElementById("attSubjCreditsInput");
    const attSubjTargetInput = document.getElementById("attSubjTargetInput");
    const attendanceSubjectList = document.getElementById("attendanceSubjectList");
    const attendanceEmpty = document.getElementById("attendanceEmpty");

    // CGPA DOM
    const cgpaRingCircle = document.getElementById("cgpaRingCircle");
    const cgpaValue = document.getElementById("cgpaValue");
    const cgpaCreditsSummary = document.getElementById("cgpaCreditsSummary");
    const addSemesterForm = document.getElementById("addSemesterForm");
    const semLabelInput = document.getElementById("semLabelInput");
    const semSgpaInput = document.getElementById("semSgpaInput");
    const semCreditsInput = document.getElementById("semCreditsInput");
    const semesterList = document.getElementById("semesterList");
    const semesterEmpty = document.getElementById("semesterEmpty");
    const targetCgpaInput = document.getElementById("targetCgpaInput");
    const nextSemCreditsInput = document.getElementById("nextSemCreditsInput");
    const targetCgpaResult = document.getElementById("targetCgpaResult");

    // Exams & Tasks DOM
    const addExamForm = document.getElementById("addExamForm");
    const examTitleInput = document.getElementById("examTitleInput");
    const examSubjectSelect = document.getElementById("examSubjectSelect");
    const examDateInput = document.getElementById("examDateInput");
    const examList = document.getElementById("examList");
    const examEmpty = document.getElementById("examEmpty");
    const addTaskForm = document.getElementById("addTaskForm");
    const taskTitleInput = document.getElementById("taskTitleInput");
    const taskSubjectSelect = document.getElementById("taskSubjectSelect");
    const taskDueInput = document.getElementById("taskDueInput");
    const taskList = document.getElementById("taskList");
    const taskEmpty = document.getElementById("taskEmpty");
    const planHoursInput = document.getElementById("planHoursInput");
    const planWeekBtn = document.getElementById("planWeekBtn");

    // Focus Timer DOM
    const focusSubjectSelect = document.getElementById("focusSubjectSelect");
    const focusTaskSelect = document.getElementById("focusTaskSelect");
    const pomoPresetBtns = document.querySelectorAll("[data-pomo-preset]");
    const pomoCustomFields = document.getElementById("pomoCustomFields");
    const pomoCustomFocusInput = document.getElementById("pomoCustomFocusInput");
    const pomoCustomBreakInput = document.getElementById("pomoCustomBreakInput");
    const pomoPhaseBtns = document.querySelectorAll("[data-pomo-phase]");
    const pomoRingCircle = document.getElementById("pomoRingCircle");
    const pomoTimeDisplay = document.getElementById("pomoTimeDisplay");
    const pomoModeLabel = document.getElementById("pomoModeLabel");
    const pomoStartPauseBtn = document.getElementById("pomoStartPauseBtn");
    const pomoResetBtn = document.getElementById("pomoResetBtn");
    const focusSavedStatus = document.getElementById("focusSavedStatus");
    const focusCompleteTaskPrompt = document.getElementById("focusCompleteTaskPrompt");
    const focusCompleteTaskText = document.getElementById("focusCompleteTaskText");
    const focusSkipDoneBtn = document.getElementById("focusSkipDoneBtn");
    const focusMarkDoneBtn = document.getElementById("focusMarkDoneBtn");
    const focusTodayTotal = document.getElementById("focusTodayTotal");
    const focusStreakValue = document.getElementById("focusStreakValue");
    const focusWeeklyChart = document.getElementById("focusWeeklyChart");
    const focusWeeklyEmpty = document.getElementById("focusWeeklyEmpty");

    // Profile DOM
    const profileForm = document.getElementById("profileForm");
    const profileNameInput = document.getElementById("profileNameInput");
    const profileCourseInput = document.getElementById("profileCourseInput");
    const profileSemesterInput = document.getElementById("profileSemesterInput");
    const suggestToggleCheckbox = document.getElementById("suggestToggleCheckbox");
    const resetAllDataBtn = document.getElementById("resetAllDataBtn");

    // Modals DOM
    const confirmOverlay = document.getElementById("confirmOverlay");
    const confirmTitle = document.getElementById("confirmTitle");
    const confirmDesc = document.getElementById("confirmDesc");
    const confirmCancelBtn = document.getElementById("confirmCancelBtn");
    const confirmOkBtn = document.getElementById("confirmOkBtn");

    const onboardingOverlay = document.getElementById("onboardingOverlay");
    const onboardingForm = document.getElementById("onboardingForm");
    const onbNameInput = document.getElementById("onbNameInput");
    const onbSemesterInput = document.getElementById("onbSemesterInput");
    const onbSubjectsInput = document.getElementById("onbSubjectsInput");
    const onboardingSkipBtn = document.getElementById("onboardingSkipBtn");

    const aboutBtn = document.getElementById("aboutBtn");
    const aboutOverlay = document.getElementById("aboutOverlay");
    const aboutCloseBtn = document.getElementById("aboutCloseBtn");
    const aboutModelName = document.getElementById("aboutModelName");

    // Inline SVG Icons
    const BOT_AVATAR_SVG = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
            <path d="M6 12v5c3 3 9 3 12 0v-5" />
        </svg>
    `;
    const COPY_ICON_SVG = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
    `;
    const REGEN_ICON_SVG = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="23 4 23 10 17 10" />
            <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
        </svg>
    `;
    const THUMB_UP_SVG = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
        </svg>
    `;
    const THUMB_DOWN_SVG = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17" />
        </svg>
    `;
    const EDIT_ICON_SVG = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
        </svg>
    `;
    const FILE_ICON_SVG = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
        </svg>
    `;
    const DELETE_ICON_SVG = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
    `;

    /* ======================================================================
       1. STUDENT DATA STORE (`studentbot-data`)
       ====================================================================== */
    function makeId(prefix) {
        if (window.crypto && typeof window.crypto.randomUUID === "function") {
            return `${prefix}-${window.crypto.randomUUID().slice(0, 8)}`;
        }
        return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    }

    function toLocalDateKey(input) {
        const d = input instanceof Date ? input : new Date(input);
        if (Number.isNaN(d.getTime())) return "";
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${y}-${m}-${day}`;
    }

    function parseLocalDate(dateStr) {
        if (!dateStr || typeof dateStr !== "string") return null;
        const parts = dateStr.split("-");
        if (parts.length !== 3) return null;
        const y = Number(parts[0]);
        const m = Number(parts[1]) - 1;
        const d = Number(parts[2]);
        const dt = new Date(y, m, d);
        return Number.isNaN(dt.getTime()) ? null : dt;
    }

    function diffCalendarDays(targetDateStr, refDate = new Date()) {
        const target = parseLocalDate(targetDateStr);
        if (!target) return null;
        const startOfToday = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
        const msPerDay = 24 * 60 * 60 * 1000;
        return Math.round((target.getTime() - startOfToday.getTime()) / msPerDay);
    }

    function addCalendarDays(dateStr, days) {
        const dt = parseLocalDate(dateStr) || new Date();
        const next = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + days);
        return toLocalDateKey(next);
    }

    function defaultStudentState() {
        return {
            profile: { name: "", course: "", semester: "" },
            subjects: [],
            exams: [],
            semesters: [],
            focusSessions: [],
            tasks: [],
            notes: [],
            quizResults: [],
            flashcards: [],
            targetCgpa: 8.5,
            nextSemCredits: 20,
            onboardingCompleted: false,
            suggestEnabled: false,
        };
    }

    const studentData = (function createStudentDataModule() {
        let state = defaultStudentState();
        const listeners = [];

        function notify() {
            listeners.forEach((fn) => {
                try {
                    fn(state);
                } catch (err) {
                    /* Isolate listener errors */
                }
            });
        }

        function load() {
            try {
                const raw = localStorage.getItem(STUDENT_DATA_KEY);
                if (!raw) {
                    state = defaultStudentState();
                    return state;
                }
                const parsed = JSON.parse(raw);
                const base = defaultStudentState();
                state = {
                    profile: { ...base.profile, ...(parsed.profile || {}) },
                    subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
                    exams: Array.isArray(parsed.exams) ? parsed.exams : [],
                    semesters: Array.isArray(parsed.semesters) ? parsed.semesters : [],
                    focusSessions: Array.isArray(parsed.focusSessions) ? parsed.focusSessions : [],
                    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
                    notes: Array.isArray(parsed.notes) ? parsed.notes : [],
                    quizResults: Array.isArray(parsed.quizResults) ? parsed.quizResults : [],
                    flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards : [],
                    targetCgpa: Number.isFinite(Number(parsed.targetCgpa))
                        ? Number(parsed.targetCgpa)
                        : 8.5,
                    nextSemCredits: Number.isFinite(Number(parsed.nextSemCredits))
                        ? Number(parsed.nextSemCredits)
                        : 20,
                    onboardingCompleted: Boolean(parsed.onboardingCompleted),
                    suggestEnabled: Boolean(parsed.suggestEnabled),
                };
            } catch (err) {
                state = defaultStudentState();
            }
            return state;
        }

        function save() {
            let result = { ok: true, quotaExceeded: false };
            try {
                localStorage.setItem(STUDENT_DATA_KEY, JSON.stringify(state));
            } catch (err) {
                const quota = isQuotaExceededError(err);
                result = { ok: false, quotaExceeded: quota };
                if (quota) {
                    showToast("Browser storage is full. Delete older notes to free space.");
                }
            }
            notify();
            return result;
        }

        function subscribe(fn) {
            if (typeof fn === "function") listeners.push(fn);
        }

        function getState() {
            return state;
        }

        function hasData() {
            const p = state.profile;
            return Boolean(
                (p.name && p.name.trim()) ||
                    (p.course && p.course.trim()) ||
                    (p.semester && p.semester.trim()) ||
                    state.subjects.length ||
                    state.exams.length ||
                    state.semesters.length ||
                    state.focusSessions.length ||
                    state.tasks.length ||
                    state.notes.length ||
                    state.quizResults.length ||
                    state.flashcards.length
            );
        }

        function setProfile({ name, course, semester }) {
            state.profile = {
                name: String(name ?? state.profile.name).trim(),
                course: String(course ?? state.profile.course).trim(),
                semester: String(semester ?? state.profile.semester).trim(),
            };
            state.onboardingCompleted = true;
            save();
        }

        function markOnboardingDone() {
            state.onboardingCompleted = true;
            save();
        }

        function addSubject({ name, attended = 0, total = 0, targetPct = 75, credits = 3, grade = null }) {
            const cleanName = String(name || "").trim();
            if (!cleanName) return null;
            const totalNum = Math.max(0, Math.floor(Number(total) || 0));
            const attendedNum = Math.max(0, Math.min(totalNum, Math.floor(Number(attended) || 0)));
            const targetNum = Math.max(1, Math.min(100, Number(targetPct) || 75));
            const creditsNum = Math.max(0, Number(credits) || 0);
            const item = {
                id: makeId("subj"),
                name: cleanName,
                attended: attendedNum,
                total: totalNum,
                targetPct: targetNum,
                credits: creditsNum,
                grade: grade === null || grade === "" ? undefined : Number(grade),
            };
            state.subjects.push(item);
            save();
            return item;
        }

        function updateSubject(id, patch) {
            const subj = state.subjects.find((s) => s.id === id);
            if (!subj) return null;
            if (patch.name !== undefined) subj.name = String(patch.name).trim() || subj.name;
            if (patch.targetPct !== undefined) {
                subj.targetPct = Math.max(1, Math.min(100, Number(patch.targetPct) || 75));
            }
            if (patch.credits !== undefined) {
                subj.credits = Math.max(0, Number(patch.credits) || 0);
            }
            const nextTotal =
                patch.total !== undefined ? Math.max(0, Math.floor(Number(patch.total) || 0)) : subj.total;
            const nextAtt =
                patch.attended !== undefined
                    ? Math.max(0, Math.floor(Number(patch.attended) || 0))
                    : subj.attended;
            subj.total = nextTotal;
            subj.attended = Math.min(nextAtt, nextTotal);
            if (patch.grade !== undefined) {
                subj.grade = patch.grade === null || patch.grade === "" ? undefined : Number(patch.grade);
            }
            save();
            return subj;
        }

        function deleteSubject(id) {
            state.subjects = state.subjects.filter((s) => s.id !== id);
            state.exams.forEach((e) => {
                if (e.subjectId === id) e.subjectId = "";
            });
            state.tasks.forEach((t) => {
                if (t.subjectId === id) t.subjectId = "";
            });
            state.notes = state.notes.filter((n) => n.subjectId !== id);
            state.flashcards = state.flashcards.filter((c) => c.subjectId !== id);
            save();
        }

        function addExam({ subjectId = "", title, date }) {
            const cleanTitle = String(title || "").trim();
            if (!cleanTitle || !date) return null;
            const item = {
                id: makeId("exam"),
                subjectId: subjectId || "",
                title: cleanTitle,
                date: String(date),
            };
            state.exams.push(item);
            save();
            return item;
        }

        function updateExam(id, patch) {
            const exam = state.exams.find((e) => e.id === id);
            if (!exam) return null;
            Object.assign(exam, patch);
            save();
            return exam;
        }

        function deleteExam(id) {
            state.exams = state.exams.filter((e) => e.id !== id);
            save();
        }

        function addSemester({ label, sgpa, credits }) {
            const cleanLabel = String(label || "").trim();
            const sgpaNum = Math.max(0, Math.min(10, Number(sgpa) || 0));
            const creditsNum = Math.max(0.5, Number(credits) || 0);
            if (!cleanLabel || creditsNum <= 0) return null;
            const item = {
                id: makeId("sem"),
                label: cleanLabel,
                sgpa: Number(sgpaNum.toFixed(2)),
                credits: creditsNum,
            };
            state.semesters.push(item);
            save();
            return item;
        }

        function updateSemester(id, patch) {
            const sem = state.semesters.find((s) => s.id === id);
            if (!sem) return null;
            if (patch.label !== undefined) sem.label = String(patch.label).trim() || sem.label;
            if (patch.sgpa !== undefined) sem.sgpa = Math.max(0, Math.min(10, Number(patch.sgpa) || 0));
            if (patch.credits !== undefined) sem.credits = Math.max(0.5, Number(patch.credits) || 1);
            save();
            return sem;
        }

        function deleteSemester(id) {
            state.semesters = state.semesters.filter((s) => s.id !== id);
            save();
        }

        function setTargetGoal(targetCgpa, nextSemCredits) {
            if (targetCgpa !== undefined) {
                state.targetCgpa = Math.max(0, Math.min(10, Number(targetCgpa) || 0));
            }
            if (nextSemCredits !== undefined) {
                state.nextSemCredits = Math.max(1, Number(nextSemCredits) || 20);
            }
            save();
        }

        function addTask({ title, subjectId = "", dueDate = "", done = false }) {
            const cleanTitle = String(title || "").trim();
            if (!cleanTitle) return null;
            const item = {
                id: makeId("task"),
                title: cleanTitle,
                subjectId: subjectId || "",
                dueDate: dueDate || "",
                done: Boolean(done),
            };
            state.tasks.push(item);
            save();
            return item;
        }

        function updateTask(id, patch) {
            const task = state.tasks.find((t) => t.id === id);
            if (!task) return null;
            if (patch.title !== undefined) task.title = String(patch.title).trim() || task.title;
            if (patch.done !== undefined) task.done = Boolean(patch.done);
            if (patch.dueDate !== undefined) task.dueDate = patch.dueDate;
            if (patch.subjectId !== undefined) task.subjectId = patch.subjectId;
            save();
            return task;
        }

        function deleteTask(id) {
            state.tasks = state.tasks.filter((t) => t.id !== id);
            save();
        }

        function addFocusSession({ date = toLocalDateKey(new Date()), minutes, task = "", subjectId = "" }) {
            const mins = Math.max(1, Math.round(Number(minutes) || 0));
            const item = {
                id: makeId("focus"),
                date: date || toLocalDateKey(new Date()),
                minutes: mins,
                task: String(task || "").trim(),
                subjectId: subjectId || "",
            };
            state.focusSessions.push(item);
            save();
            return item;
        }

        function deleteFocusSession(id) {
            state.focusSessions = state.focusSessions.filter((f) => f.id !== id);
            save();
        }

        function resetAll() {
            state = defaultStudentState();
            state.onboardingCompleted = true;
            save();
        }

        /* ---- Pure Numeric Calculation Helpers ---- */
        function calcSubjectAttendance(subj) {
            const attended = Math.max(0, Number(subj.attended) || 0);
            const total = Math.max(0, Number(subj.total) || 0);
            const targetPct = Math.max(1, Math.min(100, Number(subj.targetPct) || 75));
            const target = targetPct / 100;

            if (total <= 0) {
                return {
                    attendancePct: 0,
                    canSkip: 0,
                    classesNeeded: 0,
                    status: "Add your first class",
                    hasClasses: false,
                    isSafe: null,
                };
            }

            const safeAttended = Math.min(attended, total);
            const pct = Number(((safeAttended / total) * 100).toFixed(1));
            const ratio = safeAttended / total;

            if (ratio + 1e-9 >= target) {
                const canSkip = Math.max(0, Math.floor(safeAttended / target - total + 1e-9));
                const status =
                    canSkip > 0
                        ? `Safe: you can skip ${canSkip} more class${canSkip === 1 ? "" : "es"}`
                        : `Safe: right at ${targetPct}%`;
                return {
                    attendancePct: pct,
                    canSkip,
                    classesNeeded: 0,
                    status,
                    hasClasses: true,
                    isSafe: true,
                };
            }

            if (target >= 1) {
                return {
                    attendancePct: pct,
                    canSkip: 0,
                    classesNeeded: null,
                    status: "Cannot reach 100% after missing classes",
                    hasClasses: true,
                    isSafe: false,
                };
            }

            const classesNeeded = Math.max(
                1,
                Math.ceil((target * total - safeAttended) / (1 - target) - 1e-9)
            );
            return {
                attendancePct: pct,
                canSkip: 0,
                classesNeeded,
                status: `Attend ${classesNeeded} more to reach ${targetPct}%`,
                hasClasses: true,
                isSafe: false,
            };
        }

        function calcCgpa(semestersList) {
            let totalCredits = 0;
            let weightedSum = 0;
            (semestersList || []).forEach((sem) => {
                const cr = Math.max(0, Number(sem.credits) || 0);
                const sg = Math.max(0, Math.min(10, Number(sem.sgpa) || 0));
                if (cr > 0) {
                    totalCredits += cr;
                    weightedSum += cr * sg;
                }
            });
            const cgpa = totalCredits > 0 ? Number((weightedSum / totalCredits).toFixed(2)) : 0;
            return { cgpa, totalCredits, weightedSum };
        }

        function calcTargetSgpa(semestersList, targetCgpa, nextCredits) {
            const { totalCredits, weightedSum } = calcCgpa(semestersList);
            const target = Math.max(0, Math.min(10, Number(targetCgpa) || 0));
            const nextCr = Math.max(1, Number(nextCredits) || 20);
            const neededRaw = (target * (totalCredits + nextCr) - weightedSum) / nextCr;
            const neededSgpa = Number(neededRaw.toFixed(2));
            return {
                neededSgpa: Math.max(0, neededSgpa),
                rawNeeded: neededSgpa,
                possible: neededSgpa <= 10.0,
                alreadyMet: neededSgpa <= 0,
            };
        }

        function calcStreakDays(sessionsList, refDate = new Date()) {
            const activeDays = new Set();
            (sessionsList || []).forEach((s) => {
                if (Number(s.minutes) > 0 && s.date) {
                    const key = String(s.date).slice(0, 10);
                    if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
                        activeDays.add(key);
                    }
                }
            });
            if (!activeDays.size) return 0;

            let cursor = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
            if (!activeDays.has(toLocalDateKey(cursor))) {
                cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
                if (!activeDays.has(toLocalDateKey(cursor))) {
                    return 0;
                }
            }

            let streak = 0;
            while (activeDays.has(toLocalDateKey(cursor))) {
                streak += 1;
                cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
            }
            return streak;
        }

        function calcFocusStats(sessionsList, refDate = new Date()) {
            const todayKey = toLocalDateKey(refDate);
            const dayTotals = {};
            (sessionsList || []).forEach((s) => {
                const key = String(s.date || "").slice(0, 10);
                const mins = Math.max(0, Number(s.minutes) || 0);
                if (key && mins > 0) {
                    dayTotals[key] = (dayTotals[key] || 0) + mins;
                }
            });

            const daily7Days = [];
            let minutesThisWeek = 0;
            for (let offset = 6; offset >= 0; offset -= 1) {
                const d = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate() - offset);
                const key = toLocalDateKey(d);
                const label = d.toLocaleDateString([], { weekday: "short" }).slice(0, 3);
                const mins = dayTotals[key] || 0;
                minutesThisWeek += mins;
                daily7Days.push({ date: key, label, minutes: mins });
            }

            return {
                minutesToday: dayTotals[todayKey] || 0,
                minutesThisWeek,
                streakDays: calcStreakDays(sessionsList, refDate),
                daily7Days,
            };
        }

        function getStorageByteSize() {
            try {
                return new Blob([JSON.stringify(state)]).size;
            } catch (err) {
                return JSON.stringify(state).length;
            }
        }

        function addNote({ subjectId = "", title, content, fileName = "", pageCount = 0 }) {
            const cleanTitle = String(title || "").trim();
            let cleanContent = String(content || "").trim();
            if (!cleanTitle || !cleanContent) {
                return { error: "Note title and content are required." };
            }

            let trimmed = false;
            if (cleanContent.length > MAX_NOTE_CHARS) {
                cleanContent = cleanContent.slice(0, MAX_NOTE_CHARS);
                trimmed = true;
            }

            const item = {
                id: makeId("note"),
                subjectId: subjectId || "",
                title: cleanTitle,
                content: cleanContent,
                fileName: String(fileName || "").trim(),
                pageCount: Math.max(0, Number(pageCount) || 0),
                updatedAt: new Date().toISOString(),
            };

            const projected = JSON.stringify({
                ...state,
                notes: [item, ...state.notes],
            }).length;

            if (projected > MAX_STUDENT_DATA_BYTES) {
                return {
                    error: "Storage limit (~1.5 MB) reached. Delete older notes before adding more.",
                };
            }

            state.notes.unshift(item);
            const saveRes = save();
            if (!saveRes.ok && saveRes.quotaExceeded) {
                state.notes = state.notes.filter((n) => n.id !== item.id);
                return {
                    error: "Browser storage quota exceeded. Delete older notes to save this one.",
                };
            }
            return { note: item, trimmed };
        }

        function deleteNote(id) {
            state.notes = state.notes.filter((n) => n.id !== id);
            save();
        }

        function getSubjectNotesMeta(subjectId) {
            let matching;
            if (subjectId === "__general__") {
                matching = state.notes.filter((n) => !n.subjectId);
            } else if (!subjectId || subjectId === "__all__") {
                matching = state.notes;
            } else {
                matching = state.notes.filter((n) => n.subjectId === subjectId);
            }
            if (!matching.length) {
                return { text: "", totalChars: 0, isTruncated: false };
            }
            const combined = matching
                .map((n) => `## ${n.title}\n${n.content}`)
                .join("\n\n");
            return {
                text: combined.slice(0, MAX_NOTES_CONTEXT_CHARS),
                totalChars: combined.length,
                isTruncated: combined.length > MAX_NOTES_CONTEXT_CHARS,
            };
        }

        function getSubjectNotesText(subjectId) {
            return getSubjectNotesMeta(subjectId).text;
        }

        function getSubjectNotesItems(subjectId) {
            let matching;
            if (subjectId === "__general__") {
                matching = state.notes.filter((n) => !n.subjectId);
            } else if (!subjectId || subjectId === "__all__") {
                matching = state.notes;
            } else {
                matching = state.notes.filter((n) => n.subjectId === subjectId);
            }
            return matching
                .filter((n) => typeof n.content === "string" && n.content.trim())
                .map((n) => ({
                    title: n.title || "Untitled Note",
                    subject: getSubjectName(n.subjectId) || "General",
                    text: n.content,
                }));
        }

        function addQuizResult({ subjectId = "", subjectName = "", score, total, date, weakTopics = [] }) {
            const item = {
                id: makeId("quiz"),
                subjectId: subjectId || "",
                subjectName: subjectName || getSubjectName(subjectId) || "General",
                score: Number(score) || 0,
                total: Number(total) || 0,
                date: date || toLocalDateKey(new Date()),
                weakTopics: Array.isArray(weakTopics) ? weakTopics : [],
            };
            state.quizResults.unshift(item);
            if (state.quizResults.length > 30) {
                state.quizResults = state.quizResults.slice(0, 30);
            }
            save();
            return item;
        }

        function getWeakTopics() {
            const counts = {};
            state.quizResults.slice(0, 10).forEach((q) => {
                (q.weakTopics || []).forEach((t) => {
                    const clean = String(t || "").trim();
                    if (clean) counts[clean] = (counts[clean] || 0) + 1;
                });
            });
            return Object.entries(counts)
                .sort((a, b) => b[1] - a[1])
                .map(([topic]) => topic)
                .slice(0, 8);
        }

        function addFlashcards(subjectId, cards) {
            const today = toLocalDateKey(new Date());
            const created = (cards || []).map((c) => ({
                id: makeId("fc"),
                subjectId: subjectId || "",
                front: String(c.front || "").trim(),
                back: String(c.back || "").trim(),
                topic: String(c.topic || "General").trim() || "General",
                box: 1,
                nextReview: today,
            }));
            state.flashcards.push(...created);
            save();
            return created;
        }

        function getDueFlashcards(todayKey = toLocalDateKey(new Date())) {
            return state.flashcards.filter((c) => !c.nextReview || c.nextReview <= todayKey);
        }

        function reviewFlashcard(id, gotIt, todayKey = toLocalDateKey(new Date())) {
            const card = state.flashcards.find((c) => c.id === id);
            if (!card) return null;
            if (gotIt) {
                card.box = Math.min(5, (Number(card.box) || 1) + 1);
            } else {
                card.box = 1;
            }
            const intervalDays = LEITNER_INTERVALS_DAYS[card.box - 1] || 1;
            card.nextReview = addCalendarDays(todayKey, intervalDays);
            save();
            return card;
        }

        function addPlannedTasks(planItems) {
            const created = [];
            (planItems || []).forEach((item) => {
                const subjNameLower = String(item.subject || "").trim().toLowerCase();
                const matchedSubj = state.subjects.find(
                    (s) => s.name.toLowerCase() === subjNameLower
                );
                const mins = Number(item.minutes) || 0;
                const taskObj = {
                    id: makeId("task"),
                    title: mins > 0 ? `${item.task} (${mins}m)` : item.task,
                    subjectId: matchedSubj ? matchedSubj.id : "",
                    dueDate: item.date || "",
                    done: false,
                    minutes: mins > 0 ? mins : undefined,
                };
                state.tasks.push(taskObj);
                created.push(taskObj);
            });
            save();
            return created;
        }

        function setSuggestEnabled(enabled) {
            state.suggestEnabled = Boolean(enabled);
            save();
        }

        function getSubjectName(subjectId) {
            if (!subjectId) return "";
            const found = state.subjects.find((s) => s.id === subjectId);
            return found ? found.name : "";
        }

        function getSummary(refDate = new Date()) {
            let sumAtt = 0;
            let sumTot = 0;
            const subjectSummaries = state.subjects.map((subj) => {
                const stats = calcSubjectAttendance(subj);
                sumAtt += Math.min(Math.max(0, Number(subj.attended) || 0), Math.max(0, Number(subj.total) || 0));
                sumTot += Math.max(0, Number(subj.total) || 0);
                return {
                    name: subj.name,
                    attended: subj.attended,
                    total: subj.total,
                    targetPct: subj.targetPct || 75,
                    attendancePct: stats.attendancePct,
                    canSkip: stats.canSkip,
                    classesNeeded: stats.classesNeeded,
                };
            });

            const overallAttendancePct =
                sumTot > 0 ? Number(((sumAtt / sumTot) * 100).toFixed(1)) : null;

            const upcomingExams = state.exams
                .map((exam) => ({
                    title: exam.title,
                    subject: getSubjectName(exam.subjectId) || undefined,
                    date: exam.date,
                    daysLeft: diffCalendarDays(exam.date, refDate),
                }))
                .filter((e) => e.daysLeft !== null && e.daysLeft >= 0)
                .sort((a, b) => a.daysLeft - b.daysLeft)
                .slice(0, 8);

            const cgpaStats = calcCgpa(state.semesters);
            const targetStats = calcTargetSgpa(
                state.semesters,
                state.targetCgpa,
                state.nextSemCredits
            );
            const focusStats = calcFocusStats(state.focusSessions, refDate);

            const pendingTasks = state.tasks
                .filter((t) => !t.done)
                .map((t) => ({
                    title: t.title,
                    subject: getSubjectName(t.subjectId) || undefined,
                    dueDate: t.dueDate || undefined,
                }))
                .slice(0, 10);

            const summary = {
                today: toLocalDateKey(refDate),
                profile: {
                    name: state.profile.name || undefined,
                    course: state.profile.course || undefined,
                    semester: state.profile.semester || undefined,
                },
                overallAttendancePct,
                subjects: subjectSummaries,
                upcomingExams,
                cgpa: {
                    current: cgpaStats.cgpa,
                    totalCredits: cgpaStats.totalCredits,
                    semestersCount: state.semesters.length,
                    targetCgpa: state.targetCgpa,
                    nextSemCredits: state.nextSemCredits,
                    neededNextSgpa: targetStats.neededSgpa,
                    targetPossible: targetStats.possible,
                },
                focus: {
                    minutesToday: focusStats.minutesToday,
                    minutesThisWeek: focusStats.minutesThisWeek,
                    streakDays: focusStats.streakDays,
                },
                tasks: {
                    pendingCount: state.tasks.filter((t) => !t.done).length,
                    completedCount: state.tasks.filter((t) => t.done).length,
                    pending: pendingTasks,
                },
                weakTopics: getWeakTopics().slice(0, 6),
                dueFlashcardsCount: getDueFlashcards(toLocalDateKey(refDate)).length,
            };

            // Keep summary compact and guaranteed under backend 4 KB limit
            if (JSON.stringify(summary).length > 3600) {
                summary.subjects = summary.subjects.slice(0, 12);
                summary.upcomingExams = summary.upcomingExams.slice(0, 5);
                summary.tasks.pending = summary.tasks.pending.slice(0, 5);
            }
            return summary;
        }

        return {
            load,
            save,
            subscribe,
            getState,
            hasData,
            setProfile,
            markOnboardingDone,
            addSubject,
            updateSubject,
            deleteSubject,
            addExam,
            updateExam,
            deleteExam,
            addSemester,
            updateSemester,
            deleteSemester,
            setTargetGoal,
            addTask,
            updateTask,
            deleteTask,
            addFocusSession,
            deleteFocusSession,
            addNote,
            deleteNote,
            getSubjectNotesMeta,
            getSubjectNotesText,
            getSubjectNotesItems,
            getStorageByteSize,
            addQuizResult,
            getWeakTopics,
            addFlashcards,
            getDueFlashcards,
            reviewFlashcard,
            addPlannedTasks,
            setSuggestEnabled,
            resetAll,
            calcSubjectAttendance,
            calcCgpa,
            calcTargetSgpa,
            calcStreakDays,
            calcFocusStats,
            getSubjectName,
            getSummary,
        };
    })();

    // App Chat State
    let chats = [];
    let feedbackMap = {};
    let activeSessionId = "";
    let selectedMode = "Normal";
    let selectedNotesScope = "";
    const pendingChatNotesScope = {};
    let pendingAttachment = null;
    let isGenerating = false;
    let activeAbortController = null;
    let userScrolledUp = false;
    let toastTimer = null;
    let lastFailedPayload = null;
    let ttsEnabled = false;
    let speechRecognition = null;
    let isListening = false;
    let pendingConfirmAction = null;
    let sidebarPinned = true;
    let hoverOpenTimer = null;
    let hoverCloseTimer = null;
    let isPointerInsideSidebar = false;
    let isPointerDragging = false;
    let ignoreHoverUntilLeave = false;
    let suppressFocusPeek = false;

    /* ----------------------------------------------------------------------
       Utilities & LocalStorage Chat State
       ---------------------------------------------------------------------- */
    function generateSessionId() {
        if (window.crypto && typeof window.crypto.randomUUID === "function") {
            return `sb-${window.crypto.randomUUID()}`;
        }
        return `sb-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }

    function formatTime(isoString) {
        const date = isoString ? new Date(isoString) : new Date();
        if (Number.isNaN(date.getTime())) return "";
        return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    }

    function loadStorageState() {
        try {
            const rawChats = localStorage.getItem(CHATS_KEY);
            const parsed = rawChats ? JSON.parse(rawChats) : [];
            chats = Array.isArray(parsed) ? parsed : [];
        } catch (err) {
            chats = [];
        }

        try {
            const rawFeedback = localStorage.getItem(FEEDBACK_KEY);
            const parsedFb = rawFeedback ? JSON.parse(rawFeedback) : {};
            feedbackMap = parsedFb && typeof parsedFb === "object" ? parsedFb : {};
        } catch (err) {
            feedbackMap = {};
        }

        try {
            const savedSession = localStorage.getItem(ACTIVE_SESSION_KEY);
            activeSessionId = savedSession || generateSessionId();
            localStorage.setItem(ACTIVE_SESSION_KEY, activeSessionId);
        } catch (err) {
            activeSessionId = generateSessionId();
        }
    }

    function isQuotaExceededError(err) {
        if (!err) return false;
        return (
            err.name === "QuotaExceededError" ||
            err.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
            err.code === 22 ||
            err.code === 1014
        );
    }

    function saveStorageState() {
        try {
            localStorage.setItem(CHATS_KEY, JSON.stringify(chats));
            localStorage.setItem(FEEDBACK_KEY, JSON.stringify(feedbackMap));
            localStorage.setItem(ACTIVE_SESSION_KEY, activeSessionId);
        } catch (err) {
            if (isQuotaExceededError(err)) {
                showToast("Browser storage is full. Clear old chats or notes to free space.");
            }
        }
    }

    function getActiveChat() {
        return chats.find((c) => c.id === activeSessionId) || null;
    }

    function ensureChat(sessionId, firstTitle) {
        let chat = chats.find((c) => c.id === sessionId);
        const now = new Date().toISOString();
        if (!chat) {
            chat = {
                id: sessionId,
                title: (firstTitle || "New study chat").trim() || "New study chat",
                createdAt: now,
                updatedAt: now,
                notesScope: pendingChatNotesScope[sessionId] || "",
                messages: [],
            };
            chats.unshift(chat);
        }
        return chat;
    }

    function upsertMessage(sessionId, msgObj) {
        const chat = ensureChat(sessionId, msgObj.role === "user" ? msgObj.text : "New study chat");
        chat.messages.push(msgObj);
        chat.updatedAt = new Date().toISOString();
        if (msgObj.role === "user" && chat.messages.length === 1) {
            chat.title = msgObj.text.trim();
        }
        saveStorageState();
        renderHistoryList();
        return chat.messages.length - 1;
    }

    /* ----------------------------------------------------------------------
       Toast & Confirm Dialog
       ---------------------------------------------------------------------- */
    function hideToast() {
        if (!uiToast) return;
        uiToast.classList.remove("is-visible");
        clearTimeout(toastTimer);
    }

    function showToast(message, options = {}) {
        if (!uiToast || !toastMessage) return;
        const { retryPayload = null, duration = 3000 } = options;

        toastMessage.textContent = message;
        lastFailedPayload = retryPayload;

        if (toastRetryBtn) {
            toastRetryBtn.hidden = !retryPayload;
        }

        uiToast.classList.add("is-visible");
        clearTimeout(toastTimer);

        if (duration > 0) {
            toastTimer = setTimeout(hideToast, retryPayload ? 7500 : duration);
        }
    }

    function openConfirmDialog({ title, description, okLabel = "Confirm", onConfirm }) {
        if (!confirmOverlay) return;
        clearSidebarPeekTimers();
        setSidebarPeek(false);
        if (confirmTitle) confirmTitle.textContent = title;
        if (confirmDesc) confirmDesc.textContent = description;
        if (confirmOkBtn) confirmOkBtn.textContent = okLabel;
        pendingConfirmAction = onConfirm;
        confirmOverlay.hidden = false;
        if (confirmCancelBtn) confirmCancelBtn.focus();
    }

    function closeConfirmDialog() {
        if (!confirmOverlay) return;
        confirmOverlay.hidden = true;
        pendingConfirmAction = null;
    }

    /* ----------------------------------------------------------------------
       Theme Toggle
       ---------------------------------------------------------------------- */
    function applyTheme(theme) {
        const isLight = theme === "light";
        root.setAttribute("data-theme", theme);

        if (themeLabel) {
            themeLabel.textContent = isLight ? "Light theme" : "Dark theme";
        }
        if (topThemeLabel) {
            topThemeLabel.textContent = isLight ? "Switch to dark theme" : "Switch to light theme";
        }
        themeToggleBtns.forEach((btn) => {
            const label = isLight ? "Switch to dark theme" : "Switch to light theme";
            btn.setAttribute("aria-pressed", String(isLight));
            btn.setAttribute("aria-label", label);
            btn.setAttribute("title", label);
        });

        try {
            localStorage.setItem(THEME_KEY, theme);
        } catch (err) {
            /* Ignore storage errors */
        }
    }

    function initTheme() {
        const initial = root.getAttribute("data-theme") === "light" ? "light" : "dark";
        applyTheme(initial);

        themeToggleBtns.forEach((btn) => {
            btn.addEventListener("click", () => {
                const next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
                applyTheme(next);
            });
        });
    }

    /* ----------------------------------------------------------------------
       Drawers, Modals & Keyboard Shortcuts
       ---------------------------------------------------------------------- */
    function isDesktopViewport() {
        return typeof window.matchMedia === "function"
            ? window.matchMedia("(min-width: 901px)").matches
            : true;
    }

    function isAnyDialogOpen() {
        return Boolean(
            (composerToolsPopover && !composerToolsPopover.hidden) ||
                (dashboardPanel && !dashboardPanel.hidden) ||
                (aboutOverlay && !aboutOverlay.hidden) ||
                (confirmOverlay && !confirmOverlay.hidden) ||
                (onboardingOverlay && !onboardingOverlay.hidden)
        );
    }

    function clearSidebarPeekTimers() {
        clearTimeout(hoverOpenTimer);
        clearTimeout(hoverCloseTimer);
        hoverOpenTimer = null;
        hoverCloseTimer = null;
    }

    function setSidebarPeek(peeking) {
        if (!sidebar) return;
        sidebar.classList.toggle("is-peeking", Boolean(peeking));
    }

    function scheduleSidebarPeekOpen() {
        clearTimeout(hoverCloseTimer);
        clearTimeout(hoverOpenTimer);
        if (
            sidebarPinned ||
            !isDesktopViewport() ||
            ignoreHoverUntilLeave ||
            isPointerDragging ||
            isAnyDialogOpen()
        ) {
            return;
        }
        hoverOpenTimer = window.setTimeout(() => {
            if (
                !sidebarPinned &&
                isDesktopViewport() &&
                isPointerInsideSidebar &&
                !ignoreHoverUntilLeave &&
                !isPointerDragging &&
                !isAnyDialogOpen()
            ) {
                setSidebarPeek(true);
            }
        }, 120);
    }

    function scheduleSidebarPeekClose() {
        clearTimeout(hoverOpenTimer);
        clearTimeout(hoverCloseTimer);
        hoverCloseTimer = window.setTimeout(() => {
            if (
                !sidebarPinned &&
                isDesktopViewport() &&
                !isPointerInsideSidebar &&
                (!sidebar || !sidebar.contains(document.activeElement) || suppressFocusPeek)
            ) {
                setSidebarPeek(false);
            }
        }, 250);
    }

    function applySidebarPinnedState(pinned, { fromUserToggle = false } = {}) {
        sidebarPinned = Boolean(pinned);
        root.setAttribute("data-sidebar-pinned", sidebarPinned ? "true" : "false");
        try {
            localStorage.setItem(SIDEBAR_PINNED_KEY, String(sidebarPinned));
        } catch (err) {
            /* Ignore storage errors */
        }
        if (sidebarPinBtn) {
            sidebarPinBtn.setAttribute("aria-expanded", String(sidebarPinned));
            const label = sidebarPinned ? "Collapse sidebar" : "Expand sidebar";
            sidebarPinBtn.setAttribute("aria-label", label);
            sidebarPinBtn.setAttribute("title", `${label} (Ctrl+B)`);
        }

        clearSidebarPeekTimers();
        if (sidebarPinned) {
            ignoreHoverUntilLeave = false;
            suppressFocusPeek = false;
            setSidebarPeek(false);
        } else if (fromUserToggle) {
            setSidebarPeek(false);
            ignoreHoverUntilLeave = isPointerInsideSidebar;
            suppressFocusPeek = true;
        }
    }

    function toggleSidebarPinned() {
        if (!isDesktopViewport()) {
            setSidebarOpen(!sidebar || !sidebar.classList.contains("is-open"));
            return;
        }
        applySidebarPinnedState(!sidebarPinned, { fromUserToggle: true });
    }

    function initDesktopSidebarRail() {
        let initialPinned = true;
        try {
            const saved = localStorage.getItem(SIDEBAR_PINNED_KEY);
            initialPinned = saved !== "false";
        } catch (err) {
            initialPinned = true;
        }
        applySidebarPinnedState(initialPinned);

        if (sidebarPinBtn) {
            sidebarPinBtn.addEventListener("click", (event) => {
                event.stopPropagation();
                toggleSidebarPinned();
            });
        }

        if (sidebarSearchBtn) {
            sidebarSearchBtn.addEventListener("click", (event) => {
                event.stopPropagation();
                if (!sidebarPinned && isDesktopViewport()) {
                    ignoreHoverUntilLeave = false;
                    suppressFocusPeek = false;
                    clearSidebarPeekTimers();
                    setSidebarPeek(true);
                }
                window.requestAnimationFrame(() => {
                    if (chatSearchInput) chatSearchInput.focus();
                });
            });
        }

        document.addEventListener("pointerdown", () => {
            isPointerDragging = true;
        });
        document.addEventListener("pointerup", () => {
            isPointerDragging = false;
        });
        document.addEventListener("pointercancel", () => {
            isPointerDragging = false;
        });

        if (sidebar) {
            sidebar.addEventListener("mouseenter", (event) => {
                isPointerInsideSidebar = true;
                clearTimeout(hoverCloseTimer);
                if (event.buttons && event.buttons !== 0) {
                    isPointerDragging = true;
                    return;
                }
                if (!sidebarPinned && isDesktopViewport()) {
                    scheduleSidebarPeekOpen();
                }
            });

            sidebar.addEventListener("mouseleave", () => {
                isPointerInsideSidebar = false;
                ignoreHoverUntilLeave = false;
                clearTimeout(hoverOpenTimer);
                if (!sidebarPinned && isDesktopViewport()) {
                    scheduleSidebarPeekClose();
                }
            });

            sidebar.addEventListener("focusin", (event) => {
                if (sidebarPinned || !isDesktopViewport() || isAnyDialogOpen()) return;
                if (suppressFocusPeek && event.target === sidebarPinBtn) return;
                suppressFocusPeek = false;
                clearTimeout(hoverCloseTimer);
                setSidebarPeek(true);
            });

            sidebar.addEventListener("focusout", () => {
                window.setTimeout(() => {
                    if (sidebarPinned || !isDesktopViewport()) return;
                    if (!sidebar.contains(document.activeElement)) {
                        suppressFocusPeek = false;
                        if (!isPointerInsideSidebar) {
                            scheduleSidebarPeekClose();
                        }
                    }
                }, 0);
            });
        }

        if (typeof window.matchMedia === "function") {
            const mq = window.matchMedia("(min-width: 901px)");
            if (typeof mq.addEventListener === "function") {
                mq.addEventListener("change", () => {
                    clearSidebarPeekTimers();
                    setSidebarPeek(false);
                    ignoreHoverUntilLeave = false;
                    suppressFocusPeek = false;
                });
            }
        }
    }

    function setSidebarOpen(isOpen) {
        if (!sidebar || !sidebarBackdrop || !menuToggleBtn) return;
        sidebar.classList.toggle("is-open", isOpen);
        sidebarBackdrop.classList.toggle("is-visible", isOpen);
        menuToggleBtn.setAttribute("aria-expanded", String(isOpen));
        if (isOpen && sidebarCloseBtn) {
            sidebarCloseBtn.focus();
        }
    }

    const LIBRARY_TABS = new Set(["notes", "quiz", "flashcards"]);

    function setActiveNav(targetName) {
        navItems.forEach((item) => {
            const match = item.getAttribute("data-nav") === targetName;
            item.classList.toggle("is-active", match);
            if (match) {
                item.setAttribute("aria-current", "page");
            } else {
                item.removeAttribute("aria-current");
            }
        });
    }

    function getCurrentDashboardTabKey() {
        const activeTab = Array.from(toolTabs).find((t) => t.classList.contains("is-active"));
        return activeTab ? activeTab.getAttribute("data-tool-tab") || "overview" : "overview";
    }

    function syncNavWithDrawerState() {
        if (!dashboardPanel || dashboardPanel.hidden) {
            setActiveNav("Assistant");
            return;
        }
        const tabKey = getCurrentDashboardTabKey();
        setActiveNav(LIBRARY_TABS.has(tabKey) ? "Library" : "My Dashboard");
    }

    function updateDashboardTabsFade() {
        if (!dashboardTabsBar) return;
        const maxScroll = dashboardTabsBar.scrollWidth - dashboardTabsBar.clientWidth;
        if (maxScroll <= 2) {
            dashboardTabsBar.classList.remove("has-fade-left", "has-fade-right");
            return;
        }
        dashboardTabsBar.classList.toggle("has-fade-left", dashboardTabsBar.scrollLeft > 4);
        dashboardTabsBar.classList.toggle(
            "has-fade-right",
            dashboardTabsBar.scrollLeft < maxScroll - 4
        );
    }

    function setDashboardOpen(isOpen) {
        if (!dashboardPanel || !dashboardOverlay) return;
        dashboardPanel.hidden = !isOpen;
        dashboardOverlay.hidden = !isOpen;
        if (isOpen) {
            clearSidebarPeekTimers();
            setSidebarPeek(false);
            renderDashboard();
            syncNavWithDrawerState();
            window.requestAnimationFrame(updateDashboardTabsFade);
            if (dashboardCloseBtn) dashboardCloseBtn.focus();
        } else {
            syncNavWithDrawerState();
        }
    }

    function setAboutDialogOpen(isOpen) {
        if (!aboutOverlay) return;
        aboutOverlay.hidden = !isOpen;
        if (isOpen) {
            clearSidebarPeekTimers();
            setSidebarPeek(false);
            if (aboutCloseBtn) aboutCloseBtn.focus();
        }
    }

    function setExportMenuOpen(isOpen) {
        if (!exportMenu || !exportMenuBtn) return;
        exportMenu.hidden = !isOpen;
        exportMenuBtn.setAttribute("aria-expanded", String(isOpen));
    }

    function closeOnboarding() {
        if (!onboardingOverlay) return;
        onboardingOverlay.hidden = true;
    }

    function closeAllOverlays() {
        setToolsPopoverOpen(false, {
            restoreFocus: Boolean(composerToolsPopover && !composerToolsPopover.hidden),
        });
        setExportMenuOpen(false);
        closeConfirmDialog();
        setAboutDialogOpen(false);
        setDashboardOpen(false);
        if (onboardingOverlay && !onboardingOverlay.hidden) {
            studentData.markOnboardingDone();
            closeOnboarding();
        }
        if (sidebar && sidebar.classList.contains("is-open")) {
            setSidebarOpen(false);
            if (menuToggleBtn) menuToggleBtn.focus();
        }
    }

    function initNavigationAndShortcuts() {
        if (menuToggleBtn) {
            menuToggleBtn.addEventListener("click", () => {
                setSidebarOpen(!sidebar.classList.contains("is-open"));
            });
        }
        if (sidebarCloseBtn) {
            sidebarCloseBtn.addEventListener("click", () => {
                setSidebarOpen(false);
                if (menuToggleBtn) menuToggleBtn.focus();
            });
        }
        if (sidebarBackdrop) {
            sidebarBackdrop.addEventListener("click", () => setSidebarOpen(false));
        }

        if (dashboardCloseBtn) {
            dashboardCloseBtn.addEventListener("click", () => setDashboardOpen(false));
        }
        if (dashboardOverlay) {
            dashboardOverlay.addEventListener("click", () => setDashboardOpen(false));
        }

        if (confirmCancelBtn) {
            confirmCancelBtn.addEventListener("click", closeConfirmDialog);
        }
        if (confirmOverlay) {
            confirmOverlay.addEventListener("click", (event) => {
                if (event.target === confirmOverlay) closeConfirmDialog();
            });
        }
        if (confirmOkBtn) {
            confirmOkBtn.addEventListener("click", () => {
                const action = pendingConfirmAction;
                closeConfirmDialog();
                if (typeof action === "function") action();
            });
        }

        if (aboutBtn) {
            aboutBtn.addEventListener("click", () => {
                setExportMenuOpen(false);
                setAboutDialogOpen(true);
            });
        }
        if (aboutCloseBtn) {
            aboutCloseBtn.addEventListener("click", () => setAboutDialogOpen(false));
        }
        if (aboutOverlay) {
            aboutOverlay.addEventListener("click", (event) => {
                if (event.target === aboutOverlay) setAboutDialogOpen(false);
            });
        }

        document.addEventListener("click", (event) => {
            if (
                exportMenu &&
                !exportMenu.hidden &&
                exportMenuBtn &&
                !exportMenu.contains(event.target) &&
                !exportMenuBtn.contains(event.target)
            ) {
                setExportMenuOpen(false);
            }
            if (
                composerToolsPopover &&
                !composerToolsPopover.hidden &&
                !composerToolsPopover.contains(event.target) &&
                composerToolsBtn &&
                !composerToolsBtn.contains(event.target)
            ) {
                setToolsPopoverOpen(false, { restoreFocus: false });
            }
        });

        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
                closeAllOverlays();
                return;
            }
            if (
                (event.ctrlKey || event.metaKey) &&
                !event.shiftKey &&
                !event.altKey &&
                event.key.toLowerCase() === "b"
            ) {
                event.preventDefault();
                toggleSidebarPinned();
                return;
            }
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                startNewChat();
                return;
            }
            if ((event.ctrlKey || event.metaKey) && event.key === "/") {
                event.preventDefault();
                if (messageInput) messageInput.focus();
            }
        });
    }

    /* ----------------------------------------------------------------------
       First-Run Onboarding
       ---------------------------------------------------------------------- */
    function initOnboarding() {
        const state = studentData.getState();
        if (!state.onboardingCompleted && !studentData.hasData() && onboardingOverlay) {
            onboardingOverlay.hidden = false;
            if (onbNameInput) onbNameInput.focus();
        }

        if (onboardingSkipBtn) {
            onboardingSkipBtn.addEventListener("click", () => {
                studentData.markOnboardingDone();
                closeOnboarding();
            });
        }

        if (onboardingForm) {
            onboardingForm.addEventListener("submit", (event) => {
                event.preventDefault();
                const name = onbNameInput ? onbNameInput.value.trim() : "";
                const semester = onbSemesterInput ? onbSemesterInput.value.trim() : "";
                const subjectsRaw = onbSubjectsInput ? onbSubjectsInput.value : "";

                studentData.setProfile({ name, semester });
                subjectsRaw
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .forEach((subjName) => {
                        studentData.addSubject({ name: subjName, attended: 0, total: 0, targetPct: 75, credits: 3 });
                    });

                closeOnboarding();
                showToast("Study profile saved! Open My Dashboard anytime to update stats.");
            });
        }
    }

    /* ----------------------------------------------------------------------
       Smart Auto-Scroll
       ---------------------------------------------------------------------- */
    const scrollContainer = document.querySelector(".workspace") || mainContent;

    function isNearBottom() {
        if (!scrollContainer) return true;
        return (
            scrollContainer.scrollHeight -
                scrollContainer.scrollTop -
                scrollContainer.clientHeight <
            SCROLL_THRESHOLD_PX
        );
    }

    function updateScrollButton() {
        if (!scrollBottomBtn || !chatThread || chatThread.hidden) {
            if (scrollBottomBtn) scrollBottomBtn.hidden = true;
            return;
        }
        scrollBottomBtn.hidden = isNearBottom();
    }

    function scrollToBottom(smooth = false) {
        if (!scrollContainer) return;
        scrollContainer.scrollTo({
            top: scrollContainer.scrollHeight,
            behavior: smooth ? "smooth" : "auto",
        });
        userScrolledUp = false;
        updateScrollButton();
    }

    function initScrollTracking() {
        if (!scrollContainer) return;
        scrollContainer.addEventListener("scroll", () => {
            userScrolledUp = !isNearBottom();
            updateScrollButton();
        });
        if (scrollBottomBtn) {
            scrollBottomBtn.addEventListener("click", () => scrollToBottom(true));
        }
    }

    /* ----------------------------------------------------------------------
       Markdown, Sanitization & Code Blocks
       ---------------------------------------------------------------------- */
    function configureMarkdown() {
        if (window.marked && typeof window.marked.setOptions === "function") {
            window.marked.setOptions({ gfm: true, breaks: true });
        }
    }

    function escapeHtml(text) {
        const div = document.createElement("div");
        div.textContent = text;
        return div.innerHTML;
    }

    function renderMarkdownInto(container, markdownText, { highlightCode = true } = {}) {
        if (!container) return;

        let html = "";
        if (window.marked && typeof window.marked.parse === "function") {
            html = window.marked.parse(markdownText || "");
        } else {
            html = `<p>${escapeHtml(markdownText || "").replace(/\n/g, "<br>")}</p>`;
        }

        if (window.DOMPurify && typeof window.DOMPurify.sanitize === "function") {
            html = window.DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
        }

        container.innerHTML = html;

        container.querySelectorAll("a").forEach((link) => {
            link.setAttribute("target", "_blank");
            link.setAttribute("rel", "noopener noreferrer");
        });

        container.querySelectorAll("table").forEach((table) => {
            if (table.parentElement && table.parentElement.classList.contains("table-wrap")) return;
            const wrap = document.createElement("div");
            wrap.className = "table-wrap";
            table.parentNode.insertBefore(wrap, table);
            wrap.appendChild(table);
        });

        container.querySelectorAll("pre").forEach((pre) => {
            if (pre.parentElement && pre.parentElement.classList.contains("code-block")) return;
            const codeEl = pre.querySelector("code");
            const rawCode = codeEl ? codeEl.textContent : pre.textContent;

            let langLabel = "code";
            if (codeEl) {
                const langClass = Array.from(codeEl.classList).find((c) =>
                    c.startsWith("language-")
                );
                if (langClass) {
                    langLabel = langClass.replace("language-", "") || "code";
                }
                if (
                    highlightCode &&
                    window.hljs &&
                    typeof window.hljs.highlightElement === "function"
                ) {
                    try {
                        window.hljs.highlightElement(codeEl);
                    } catch (err) {
                        /* Ignore unknown language errors */
                    }
                }
            }

            const wrapper = document.createElement("div");
            wrapper.className = "code-block";

            const header = document.createElement("div");
            header.className = "code-block__header";

            const langSpan = document.createElement("span");
            langSpan.className = "code-block__lang";
            langSpan.textContent = langLabel;

            const copyBtn = document.createElement("button");
            copyBtn.type = "button";
            copyBtn.className = "code-copy-btn";
            copyBtn.setAttribute("aria-label", "Copy code snippet");
            copyBtn.innerHTML = `${COPY_ICON_SVG}<span>Copy</span>`;
            copyBtn.addEventListener("click", async () => {
                try {
                    await navigator.clipboard.writeText(rawCode || "");
                    const labelSpan = copyBtn.querySelector("span");
                    if (labelSpan) labelSpan.textContent = "Copied";
                    setTimeout(() => {
                        if (labelSpan) labelSpan.textContent = "Copy";
                    }, 1600);
                } catch (err) {
                    showToast("Could not copy to clipboard.");
                }
            });

            header.appendChild(langSpan);
            header.appendChild(copyBtn);

            pre.parentNode.insertBefore(wrapper, pre);
            wrapper.appendChild(header);
            wrapper.appendChild(pre);
        });
    }

    /* ----------------------------------------------------------------------
       Voice: Speech-to-Text & Text-to-Speech
       ---------------------------------------------------------------------- */
    function stripMarkdownForSpeech(markdown) {
        return (markdown || "")
            .replace(/```[\s\S]*?```/g, " Code snippet omitted. ")
            .replace(/`([^`]+)`/g, "$1")
            .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
            .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
            .replace(/[#>*_~|-]+/g, " ")
            .replace(/\s+/g, " ")
            .trim();
    }

    function speakText(text) {
        if (!ttsEnabled) return;
        if (!("speechSynthesis" in window)) {
            showToast("Text-to-speech is not supported in this browser.");
            return;
        }
        const clean = stripMarkdownForSpeech(text);
        if (!clean) return;
        try {
            window.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(clean);
            window.speechSynthesis.speak(utterance);
        } catch (err) {
            showToast("Unable to read reply aloud.");
        }
    }

    function initVoiceControls() {
        if (ttsToggleBtn) {
            ttsToggleBtn.addEventListener("click", () => {
                if (!("speechSynthesis" in window)) {
                    showToast("Text-to-speech is not supported in this browser.");
                    return;
                }
                ttsEnabled = !ttsEnabled;
                ttsToggleBtn.setAttribute("aria-pressed", String(ttsEnabled));
                ttsToggleBtn.setAttribute("aria-checked", String(ttsEnabled));
                if (ttsMenuState) ttsMenuState.textContent = ttsEnabled ? "On" : "Off";
                setExportMenuOpen(false);
                if (!ttsEnabled) {
                    window.speechSynthesis.cancel();
                    showToast("Read aloud disabled.");
                } else {
                    showToast("Read aloud enabled for new replies.");
                }
            });
        }

        if (micBtn) {
            const SpeechRecognitionCtor =
                window.SpeechRecognition || window.webkitSpeechRecognition;

            micBtn.addEventListener("click", () => {
                if (!SpeechRecognitionCtor) {
                    showToast("Voice input is not supported in this browser.");
                    return;
                }

                if (isListening && speechRecognition) {
                    speechRecognition.stop();
                    return;
                }

                try {
                    const recognition = new SpeechRecognitionCtor();
                    recognition.lang = "en-US";
                    recognition.interimResults = true;
                    recognition.continuous = false;

                    const baseText = messageInput ? messageInput.value.trim() : "";

                    recognition.onstart = () => {
                        isListening = true;
                        micBtn.classList.add("is-listening");
                        micBtn.setAttribute("aria-pressed", "true");
                    };

                    recognition.onresult = (event) => {
                        let transcript = "";
                        for (let i = 0; i < event.results.length; i += 1) {
                            transcript += event.results[i][0].transcript;
                        }
                        if (messageInput) {
                            messageInput.value = baseText
                                ? `${baseText} ${transcript.trim()}`
                                : transcript.trim();
                            updateComposerState();
                        }
                    };

                    recognition.onerror = (event) => {
                        if (event.error !== "aborted") {
                            showToast(`Voice input error: ${event.error || "unavailable"}.`);
                        }
                    };

                    recognition.onend = () => {
                        isListening = false;
                        micBtn.classList.remove("is-listening");
                        micBtn.setAttribute("aria-pressed", "false");
                        speechRecognition = null;
                        if (messageInput) messageInput.focus();
                    };

                    speechRecognition = recognition;
                    recognition.start();
                } catch (err) {
                    isListening = false;
                    micBtn.classList.remove("is-listening");
                    showToast("Could not start voice input.");
                }
            });
        }
    }

    /* ----------------------------------------------------------------------
       File & Client-Side PDF Extraction (.txt / .md / typed .pdf)
       ---------------------------------------------------------------------- */
    function configurePdfWorker() {
        if (typeof window !== "undefined" && window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
        }
    }

    function readFileAsArrayBuffer(file) {
        if (typeof file.arrayBuffer === "function") {
            return file.arrayBuffer();
        }
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error("Could not read the selected file."));
            reader.readAsArrayBuffer(file);
        });
    }

    function readFileAsTextAsync(file) {
        if (typeof file.text === "function") {
            return file.text();
        }
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
            reader.onerror = () => reject(new Error("Could not read the selected file."));
            reader.readAsText(file);
        });
    }

    function trimToUtf8Bytes(text, maxBytes) {
        if (typeof TextEncoder === "undefined") {
            return text.slice(0, maxBytes);
        }
        const encoder = new TextEncoder();
        if (encoder.encode(text).length <= maxBytes) return text;
        let low = 0;
        let high = text.length;
        while (low < high) {
            const mid = Math.ceil((low + high) / 2);
            if (encoder.encode(text.slice(0, mid)).length <= maxBytes) {
                low = mid;
            } else {
                high = mid - 1;
            }
        }
        return text.slice(0, low);
    }

    async function extractPdfText(file, { onProgress } = {}) {
        if (file.size > MAX_PDF_BYTES) {
            throw new Error("PDF is too large. Maximum size is 10 MB.");
        }
        configurePdfWorker();
        const pdfjs = typeof window !== "undefined" ? window.pdfjsLib : null;
        if (!pdfjs || typeof pdfjs.getDocument !== "function") {
            throw new Error("PDF reader is still loading or unavailable offline.");
        }

        const buffer = await readFileAsArrayBuffer(file);
        const loadingTask = pdfjs.getDocument({ data: buffer });
        const pdf = await loadingTask.promise;

        try {
            const totalPages = pdf.numPages || 0;
            if (totalPages > MAX_PDF_PAGES) {
                throw new Error(`PDF has ${totalPages} pages. Maximum allowed is ${MAX_PDF_PAGES} pages.`);
            }

            const pageTexts = [];
            for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
                if (typeof onProgress === "function") {
                    onProgress(pageNum, totalPages);
                }
                const page = await pdf.getPage(pageNum);
                const textContent = await page.getTextContent();
                const items = Array.isArray(textContent.items) ? textContent.items : [];
                const rawPage = items
                    .map((item) => (item && typeof item.str === "string" ? item.str : ""))
                    .join(" ");
                const cleanPage = rawPage.replace(/\s+/g, " ").trim();
                if (cleanPage) {
                    pageTexts.push(cleanPage);
                }
            }

            const combined = pageTexts.join("\n\n").trim();
            if (combined.replace(/\s+/g, "").length < 10) {
                throw new Error(
                    "No selectable text found in this PDF. Please use a typed (text-based) PDF."
                );
            }

            return {
                text: combined,
                pageCount: totalPages,
                fileName: file.name,
            };
        } finally {
            if (pdf && typeof pdf.destroy === "function") {
                try {
                    await pdf.destroy();
                } catch (err) {
                    /* Ignore cleanup error */
                }
            }
        }
    }

    function clearAttachment() {
        pendingAttachment = null;
        if (fileInput) fileInput.value = "";
        if (attachmentChip) attachmentChip.hidden = true;
        syncComposerActiveChips();
        if (attachmentName) attachmentName.textContent = "";
    }

    function initFileAttachment() {
        configurePdfWorker();
        if (attachBtn && fileInput) {
            attachBtn.addEventListener("click", () => fileInput.click());

            fileInput.addEventListener("change", async () => {
                const file = fileInput.files && fileInput.files[0];
                if (!file) return;

                const lower = file.name.toLowerCase();
                const isPdf = lower.endsWith(".pdf") || file.type === "application/pdf";
                const isText = lower.endsWith(".txt") || lower.endsWith(".md");
                if (!isPdf && !isText) {
                    showToast("Only .txt, .md, and .pdf files are supported.");
                    clearAttachment();
                    return;
                }

                try {
                    if (isPdf) {
                        if (attachmentName) attachmentName.textContent = `Reading ${file.name}...`;
                        if (attachmentChip) attachmentChip.hidden = false;
                        syncComposerActiveChips();

                        const extracted = await extractPdfText(file, {
                            onProgress: (page, total) => {
                                if (total >= 3 || file.size >= 150 * 1024) {
                                    if (attachmentName) {
                                        attachmentName.textContent = `Reading page ${page} of ${total}...`;
                                    }
                                }
                            },
                        });

                        let content = extracted.text;
                        const trimmedContent = trimToUtf8Bytes(content, MAX_ATTACHMENT_BYTES);
                        if (trimmedContent.length < content.length) {
                            content = trimmedContent;
                            showToast("Extracted PDF text trimmed to fit 300 KB chat limit.");
                        }

                        pendingAttachment = { name: file.name, content };
                        if (attachmentName) {
                            attachmentName.textContent = `${file.name} (${extracted.pageCount}p)`;
                        }
                        if (attachmentChip) attachmentChip.hidden = false;
                        syncComposerActiveChips();
                        if (messageInput) messageInput.focus();
                        return;
                    }

                    if (file.size > MAX_ATTACHMENT_BYTES) {
                        showToast("File is too large. Maximum size is 300 KB.");
                        clearAttachment();
                        return;
                    }

                    const text = await readFileAsTextAsync(file);
                    pendingAttachment = { name: file.name, content: text };
                    if (attachmentName) attachmentName.textContent = file.name;
                    if (attachmentChip) attachmentChip.hidden = false;
                    syncComposerActiveChips();
                    if (messageInput) messageInput.focus();
                } catch (err) {
                    showToast((err && err.message) || "Could not read the selected file.");
                    clearAttachment();
                }
            });
        }

        if (removeAttachmentBtn) {
            removeAttachmentBtn.addEventListener("click", clearAttachment);
        }
    }

    /* ----------------------------------------------------------------------
       Chat DOM Rendering, Message Actions & Inline Edit
       ---------------------------------------------------------------------- */
    function showChatView() {
        if (welcomeView) welcomeView.classList.add("is-hidden");
        if (chatThread) chatThread.hidden = false;
        updateScrollButton();
    }

    function showWelcomeView() {
        if (welcomeView) welcomeView.classList.remove("is-hidden");
        if (chatThread) {
            chatThread.hidden = true;
            chatThread.innerHTML = "";
        }
        userScrolledUp = false;
        updateScrollButton();
    }

    function setFeedback(sessionId, msgIndex, value) {
        const key = `${sessionId}:${msgIndex}`;
        const next = feedbackMap[key] === value ? null : value;
        if (next) {
            feedbackMap[key] = next;
        } else {
            delete feedbackMap[key];
        }
        saveStorageState();
        return next;
    }

    function getFeedback(sessionId, msgIndex) {
        return feedbackMap[`${sessionId}:${msgIndex}`] || null;
    }

    function createUserMessageElement(msgObj, msgIndex, isLatestUser) {
        const article = document.createElement("article");
        article.className = "message message--user";

        const bubble = document.createElement("div");
        bubble.className = "message__bubble";

        if (msgObj.attachmentName) {
            const attTag = document.createElement("div");
            attTag.className = "message__attachment-tag";
            attTag.innerHTML = `${FILE_ICON_SVG}<span></span>`;
            attTag.querySelector("span").textContent = msgObj.attachmentName;
            bubble.appendChild(attTag);
        }

        const textNode = document.createElement("div");
        textNode.textContent = msgObj.text;
        bubble.appendChild(textNode);

        const footer = document.createElement("div");
        footer.className = "message__footer";

        if (isLatestUser) {
            const actions = document.createElement("div");
            actions.className = "message__actions";

            const editBtn = document.createElement("button");
            editBtn.type = "button";
            editBtn.className = "msg-action-btn";
            editBtn.setAttribute("aria-label", "Edit last message");
            editBtn.title = "Edit";
            editBtn.innerHTML = EDIT_ICON_SVG;
            editBtn.addEventListener("click", () => startInlineEdit(article, msgIndex));

            actions.appendChild(editBtn);
            footer.appendChild(actions);
        }

        const timeEl = document.createElement("span");
        timeEl.className = "message__time";
        timeEl.textContent = formatTime(msgObj.timestamp);
        footer.appendChild(timeEl);

        article.appendChild(bubble);
        article.appendChild(footer);
        return article;
    }

    function startInlineEdit(articleEl, msgIndex) {
        if (isGenerating) return;
        const chat = getActiveChat();
        if (!chat || !chat.messages[msgIndex]) return;

        const targetMsg = chat.messages[msgIndex];
        const bubble = articleEl.querySelector(".message__bubble");
        const footer = articleEl.querySelector(".message__footer");
        if (!bubble || !footer) return;

        bubble.hidden = true;
        footer.hidden = true;

        const form = document.createElement("form");
        form.className = "message-edit-form";

        const textarea = document.createElement("textarea");
        textarea.className = "message-edit-textarea";
        textarea.maxLength = 2000;
        textarea.value = targetMsg.text;

        const actions = document.createElement("div");
        actions.className = "message-edit-actions";

        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "tool-btn-secondary";
        cancelBtn.textContent = "Cancel";

        const saveBtn = document.createElement("button");
        saveBtn.type = "submit";
        saveBtn.className = "tool-btn-primary";
        saveBtn.textContent = "Save & Send";

        actions.appendChild(cancelBtn);
        actions.appendChild(saveBtn);
        form.appendChild(textarea);
        form.appendChild(actions);
        articleEl.appendChild(form);
        textarea.focus();

        cancelBtn.addEventListener("click", () => {
            form.remove();
            bubble.hidden = false;
            footer.hidden = false;
        });

        form.addEventListener("submit", (event) => {
            event.preventDefault();
            const updatedText = textarea.value.trim();
            if (!updatedText) return;

            const hadReplyAfter = msgIndex < chat.messages.length - 1;
            targetMsg.text = updatedText;
            targetMsg.timestamp = new Date().toISOString();
            if (msgIndex === 0) {
                chat.title = updatedText;
            }
            chat.messages = chat.messages.slice(0, msgIndex + 1);
            saveStorageState();
            renderHistoryList();
            renderActiveConversation();

            sendMessage(updatedText, {
                skipUserAppend: true,
                replaceLast: hadReplyAfter,
                attachmentOverride: targetMsg.attachment || null,
            });
        });
    }

    function createBotMessageElement({
        text = "",
        timestamp = "",
        pending = false,
        sessionId = "",
        msgIndex = -1,
        isLatestBot = false,
        suggestions = [],
        sources = [],
    } = {}) {
        const article = document.createElement("article");
        article.className = "message message--bot";

        const row = document.createElement("div");
        row.className = "message__row";

        const avatar = document.createElement("div");
        avatar.className = "message__avatar";
        avatar.innerHTML = BOT_AVATAR_SVG;

        const body = document.createElement("div");
        body.className = "message__body";

        const content = document.createElement("div");
        content.className = "message__content";

        if (pending) {
            content.innerHTML = `
                <div class="typing-indicator" aria-label="StudentBot is typing">
                    <span class="typing-dot"></span>
                    <span class="typing-dot"></span>
                    <span class="typing-dot"></span>
                </div>
            `;
        } else {
            renderMarkdownInto(content, text, { highlightCode: true });
        }

        const footer = document.createElement("div");
        footer.className = "message__footer";

        const timeEl = document.createElement("span");
        timeEl.className = "message__time";
        timeEl.textContent = timestamp ? formatTime(timestamp) : "";

        const actions = document.createElement("div");
        actions.className = "message__actions";
        if (pending) actions.hidden = true;

        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "msg-action-btn";
        copyBtn.setAttribute("aria-label", "Copy reply");
        copyBtn.title = "Copy reply";
        copyBtn.innerHTML = COPY_ICON_SVG;

        const regenBtn = document.createElement("button");
        regenBtn.type = "button";
        regenBtn.className = "msg-action-btn";
        regenBtn.setAttribute("aria-label", "Regenerate reply");
        regenBtn.title = "Regenerate";
        regenBtn.innerHTML = REGEN_ICON_SVG;

        const thumbUpBtn = document.createElement("button");
        thumbUpBtn.type = "button";
        thumbUpBtn.className = "msg-action-btn";
        thumbUpBtn.setAttribute("aria-label", "Helpful reply");
        thumbUpBtn.title = "Thumbs up";
        thumbUpBtn.innerHTML = THUMB_UP_SVG;

        const thumbDownBtn = document.createElement("button");
        thumbDownBtn.type = "button";
        thumbDownBtn.className = "msg-action-btn";
        thumbDownBtn.setAttribute("aria-label", "Unhelpful reply");
        thumbDownBtn.title = "Thumbs down";
        thumbDownBtn.innerHTML = THUMB_DOWN_SVG;

        actions.appendChild(copyBtn);
        actions.appendChild(regenBtn);
        actions.appendChild(thumbUpBtn);
        actions.appendChild(thumbDownBtn);

        footer.appendChild(timeEl);
        footer.appendChild(actions);

        const sourcesWrap = document.createElement("div");
        sourcesWrap.className = "source-chips-wrap";
        sourcesWrap.hidden = true;

        const followupWrap = document.createElement("div");
        followupWrap.className = "followup-chips";
        followupWrap.hidden = true;

        body.appendChild(content);
        body.appendChild(sourcesWrap);
        body.appendChild(footer);
        body.appendChild(followupWrap);

        row.appendChild(avatar);
        row.appendChild(body);
        article.appendChild(row);

        function bindActionState(targetSessionId, index, rawText) {
            const currentFb = getFeedback(targetSessionId, index);
            thumbUpBtn.classList.toggle("is-active", currentFb === "up");
            thumbDownBtn.classList.toggle("is-active", currentFb === "down");

            copyBtn.onclick = async () => {
                try {
                    await navigator.clipboard.writeText(rawText || "");
                    showToast("Copied reply to clipboard.");
                } catch (err) {
                    showToast("Could not copy to clipboard.");
                }
            };

            thumbUpBtn.onclick = () => {
                const updated = setFeedback(targetSessionId, index, "up");
                thumbUpBtn.classList.toggle("is-active", updated === "up");
                thumbDownBtn.classList.remove("is-active");
            };

            thumbDownBtn.onclick = () => {
                const updated = setFeedback(targetSessionId, index, "down");
                thumbDownBtn.classList.toggle("is-active", updated === "down");
                thumbUpBtn.classList.remove("is-active");
            };

            regenBtn.onclick = () => {
                if (isGenerating) return;
                regenerateBotReply(index);
            };
        }

        if (!pending && msgIndex >= 0) {
            bindActionState(sessionId, msgIndex, text);
            if (Array.isArray(sources) && sources.length) {
                renderSourceChips(sourcesWrap, sources);
            }
            if (isLatestBot && Array.isArray(suggestions) && suggestions.length) {
                renderFollowupChips(followupWrap, suggestions);
            }
        }

        return { article, content, timeEl, actions, sourcesWrap, followupWrap, bindActionState };
    }

    function renderSourceChips(container, sources) {
        if (!container || !Array.isArray(sources) || !sources.length) return;
        container.innerHTML = "";
        container.hidden = false;

        const row = document.createElement("div");
        row.className = "source-chips";

        const label = document.createElement("span");
        label.className = "source-chips__label";
        label.textContent = "Sources";
        row.appendChild(label);

        const snippetBox = document.createElement("div");
        snippetBox.className = "source-snippet-box";
        snippetBox.hidden = true;

        let activeIndex = -1;

        sources.forEach((src, idx) => {
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "source-chip";
            const titleText = String(src.title || "Notes").trim();
            const subjectText = String(src.subject || "").trim();
            chip.textContent = subjectText && subjectText !== "General"
                ? `${titleText} · ${subjectText}`
                : titleText;
            chip.title = "Click to inspect retrieved note excerpt";

            chip.addEventListener("click", () => {
                const allChips = row.querySelectorAll(".source-chip");
                if (activeIndex === idx) {
                    activeIndex = -1;
                    chip.classList.remove("is-active");
                    snippetBox.hidden = true;
                    return;
                }
                activeIndex = idx;
                allChips.forEach((c) => c.classList.remove("is-active"));
                chip.classList.add("is-active");
                snippetBox.innerHTML = "";

                const head = document.createElement("div");
                head.className = "source-snippet-box__head";
                head.textContent = `${titleText}${subjectText ? ` (${subjectText})` : ""}`;

                const body = document.createElement("div");
                body.className = "source-snippet-box__text";
                body.textContent = src.snippet || "";

                snippetBox.appendChild(head);
                snippetBox.appendChild(body);
                snippetBox.hidden = false;
            });

            row.appendChild(chip);
        });

        container.appendChild(row);
        container.appendChild(snippetBox);
    }

    function renderFollowupChips(container, suggestions) {
        if (!container || !Array.isArray(suggestions) || !suggestions.length) return;
        container.innerHTML = "";
        suggestions.slice(0, 3).forEach((question) => {
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "followup-chip";
            chip.textContent = question;
            chip.addEventListener("click", () => {
                if (!isGenerating) sendMessage(question);
            });
            container.appendChild(chip);
        });
        container.hidden = false;
    }

    function regenerateBotReply(botMsgIndex) {
        const chat = getActiveChat();
        if (!chat || botMsgIndex <= 0) return;

        let userIdx = botMsgIndex - 1;
        while (userIdx >= 0 && chat.messages[userIdx].role !== "user") {
            userIdx -= 1;
        }
        if (userIdx < 0) return;

        const userMsg = chat.messages[userIdx];
        const isLatestTurn = botMsgIndex === chat.messages.length - 1;

        if (isLatestTurn) {
            chat.messages.pop();
            saveStorageState();
            renderActiveConversation();
            sendMessage(userMsg.text, {
                skipUserAppend: true,
                replaceLast: true,
                attachmentOverride: userMsg.attachment || null,
            });
        } else {
            sendMessage(userMsg.text, {
                attachmentOverride: userMsg.attachment || null,
            });
        }
    }

    function syncChatNotesForActiveSession() {
        const chat = getActiveChat();
        const savedScope = chat
            ? chat.notesScope || ""
            : pendingChatNotesScope[activeSessionId] || "";
        selectedNotesScope = savedScope;
        renderChatNotesDropdown();
    }

    function renderActiveConversation() {
        syncChatNotesForActiveSession();
        const chat = getActiveChat();
        if (!chat || !chat.messages.length) {
            showWelcomeView();
            return;
        }

        showChatView();
        chatThread.innerHTML = "";

        let lastUserIdx = -1;
        let lastBotIdx = -1;
        chat.messages.forEach((m, idx) => {
            if (m.role === "user") lastUserIdx = idx;
            if (m.role === "bot") lastBotIdx = idx;
        });

        chat.messages.forEach((msg, idx) => {
            if (msg.role === "user") {
                chatThread.appendChild(
                    createUserMessageElement(msg, idx, idx === lastUserIdx)
                );
            } else {
                const { article } = createBotMessageElement({
                    text: msg.text,
                    timestamp: msg.timestamp,
                    sessionId: chat.id,
                    msgIndex: idx,
                    isLatestBot: idx === lastBotIdx,
                    suggestions: msg.suggestions || [],
                    sources: msg.sources || [],
                });
                chatThread.appendChild(article);
                if (msg.model) {
                    if (modelPillText) modelPillText.textContent = msg.model;
                    if (aboutModelName) aboutModelName.textContent = msg.model;
                }
            }
        });

        scrollToBottom(false);
    }

    /* ----------------------------------------------------------------------
       Sidebar History, Export & Clear All History
       ---------------------------------------------------------------------- */
    function filterHistoryList() {
        if (!historyList) return;
        const query = chatSearchInput ? chatSearchInput.value.trim().toLowerCase() : "";
        let visibleCount = 0;

        historyList.querySelectorAll("li").forEach((li) => {
            const btn = li.querySelector(".history-item");
            const title = (btn && btn.getAttribute("data-session-title")) || "";
            const matches = !query || title.toLowerCase().includes(query);
            li.hidden = !matches;
            if (matches) visibleCount += 1;
        });

        if (historyEmpty) {
            historyEmpty.hidden = visibleCount > 0;
            historyEmpty.textContent = chats.length ? "No matching chats." : "No saved chats yet.";
        }
    }

    function renderHistoryList() {
        if (!historyList) return;
        historyList.innerHTML = "";

        chats.forEach((chat) => {
            const li = document.createElement("li");

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "history-item";
            if (chat.id === activeSessionId) {
                btn.classList.add("is-active");
            }
            btn.setAttribute("data-session-id", chat.id);
            btn.setAttribute("data-session-title", chat.title || "New study chat");

            const titleSpan = document.createElement("span");
            titleSpan.className = "history-item__title";
            titleSpan.textContent = chat.title || "New study chat";
            btn.appendChild(titleSpan);

            btn.addEventListener("click", () => {
                if (isGenerating) stopGenerating();
                activeSessionId = chat.id;
                saveStorageState();
                renderHistoryList();
                renderActiveConversation();
                setDashboardOpen(false);
                setSidebarOpen(false);
            });

            const delBtn = document.createElement("button");
            delBtn.type = "button";
            delBtn.className = "history-delete-btn";
            delBtn.setAttribute("aria-label", `Delete chat: ${chat.title || "chat"}`);
            delBtn.innerHTML = DELETE_ICON_SVG;
            delBtn.addEventListener("click", (event) => {
                event.stopPropagation();
                deleteChat(chat.id);
            });

            li.appendChild(btn);
            li.appendChild(delBtn);
            historyList.appendChild(li);
        });

        filterHistoryList();
    }

    async function resetBackendSession(sessionId) {
        try {
            await fetch("/reset", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ session_id: sessionId }),
            });
        } catch (err) {
            /* Non-blocking if backend is offline */
        }
    }

    function deleteChat(sessionId) {
        if (isGenerating && sessionId === activeSessionId) {
            stopGenerating();
        }
        chats = chats.filter((c) => c.id !== sessionId);
        resetBackendSession(sessionId);

        delete pendingChatNotesScope[sessionId];
        if (sessionId === activeSessionId) {
            activeSessionId = generateSessionId();
            syncChatNotesForActiveSession();
            showWelcomeView();
        }
        saveStorageState();
        renderHistoryList();
    }

    function startNewChat() {
        if (isGenerating) stopGenerating();
        resetBackendSession(activeSessionId);

        activeSessionId = generateSessionId();
        pendingChatNotesScope[activeSessionId] = "";
        selectedNotesScope = "";
        saveStorageState();
        renderChatNotesDropdown();
        renderHistoryList();
        showWelcomeView();
        setPromptInComposer("");
        setDashboardOpen(false);
        setSidebarOpen(false);
    }

    function clearAllHistory() {
        if (isGenerating) stopGenerating();
        chats.forEach((c) => resetBackendSession(c.id));
        resetBackendSession(activeSessionId);
        chats = [];
        feedbackMap = {};
        Object.keys(pendingChatNotesScope).forEach((k) => delete pendingChatNotesScope[k]);
        activeSessionId = generateSessionId();
        selectedNotesScope = "";
        saveStorageState();
        renderChatNotesDropdown();
        renderHistoryList();
        showWelcomeView();
        showToast("Cleared all chat history.");
    }

    function exportCurrentChat(format) {
        const chat = getActiveChat();
        if (!chat || !chat.messages.length) {
            showToast("Nothing to export in the current chat.");
            return;
        }

        const isMd = format === "md";
        const lines = [];
        if (isMd) {
            lines.push(`# ${chat.title || "StudentBot Chat"}`);
            lines.push("");
        } else {
            lines.push(`${chat.title || "StudentBot Chat"}`);
            lines.push("=".repeat(40));
            lines.push("");
        }

        chat.messages.forEach((msg) => {
            const role = msg.role === "user" ? "Student" : "StudentBot";
            const time = formatTime(msg.timestamp);
            if (isMd) {
                lines.push(`### ${role} (${time})`);
                if (msg.attachmentName) {
                    lines.push(`*Attached: ${msg.attachmentName}*`);
                }
                lines.push(msg.text);
                lines.push("");
            } else {
                lines.push(`[${time}] ${role}:`);
                if (msg.attachmentName) {
                    lines.push(`(Attached: ${msg.attachmentName})`);
                }
                lines.push(msg.text);
                lines.push("");
            }
        });

        const blob = new Blob([lines.join("\n")], {
            type: isMd ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = isMd ? "studentbot-chat.md" : "studentbot-chat.txt";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast(`Exported chat as .${format}`);
    }

    /* ----------------------------------------------------------------------
       Streaming, Fallback, Context Injection & Follow-up Suggestions
       ---------------------------------------------------------------------- */
    function setGeneratingState(generating) {
        isGenerating = generating;
        if (stopGenBtn) stopGenBtn.hidden = !generating;
        updateComposerState();
    }

    function stopGenerating() {
        if (activeAbortController) {
            activeAbortController.abort();
            activeAbortController = null;
        }
    }

    function friendlyHttpErrorMessage(status, serverMsg) {
        if (serverMsg) return serverMsg;
        if (status === 429) return "Rate limit or quota reached. Please wait a moment and retry.";
        if (status === 503) return "The AI service is temporarily overloaded. Please retry.";
        if (status >= 500) return "Server error while contacting StudentBot.";
        return "Request failed. Please try again.";
    }

    async function fallbackToStandardChat(payload, signal) {
        const res = await fetch("/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            signal,
        });

        let data = {};
        try {
            data = await res.json();
        } catch (err) {
            data = {};
        }

        if (!res.ok) {
            const err = new Error(friendlyHttpErrorMessage(res.status, data.error));
            err.status = res.status;
            throw err;
        }
        return data;
    }

    async function streamChat(payload, signal, onToken) {
        const res = await fetch("/chat/stream", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            signal,
        });

        if (!res.ok) {
            let data = {};
            try {
                data = await res.json();
            } catch (err) {
                data = {};
            }
            const err = new Error(friendlyHttpErrorMessage(res.status, data.error));
            err.status = res.status;
            err.noFallback = res.status === 400;
            throw err;
        }

        if (!res.body || typeof res.body.getReader !== "function") {
            throw new Error("Streaming is not supported in this browser.");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";
        let donePayload = null;

        while (true) {
            const { value, done } = await reader.read();
            if (value) {
                buffer += decoder.decode(value, { stream: !done }).replace(/\r\n/g, "\n");
            }
            if (done) {
                buffer += decoder.decode().replace(/\r\n/g, "\n");
            }

            const events = done ? buffer.split(/\n\n+/) : buffer.split("\n\n");
            buffer = done ? "" : (events.pop() || "");

            for (const rawEvent of events) {
                if (!rawEvent.trim()) continue;
                const lines = rawEvent.split("\n");
                for (const line of lines) {
                    if (!line.startsWith("data:")) continue;
                    const jsonStr = line.slice(5).trim();
                    if (!jsonStr) continue;

                    let parsed;
                    try {
                        parsed = JSON.parse(jsonStr);
                    } catch (err) {
                        continue;
                    }

                    if (parsed.error) {
                        throw new Error(parsed.error);
                    }
                    if (parsed.text) {
                        onToken(parsed.text);
                    }
                    if (parsed.done) {
                        donePayload = parsed;
                    }
                }
            }

            if (done) break;
        }

        if (!donePayload) {
            throw new Error("Stream ended unexpectedly.");
        }
        return donePayload;
    }

    function getConversationHistoryForApi(sessionId, { excludeTrailingUser = false, limit = 20 } = {}) {
        const chat = chats.find((c) => c.id === sessionId);
        if (!chat || !Array.isArray(chat.messages)) return [];
        const raw = excludeTrailingUser ? chat.messages.slice(0, -1) : chat.messages.slice();
        return raw
            .filter((m) => typeof m.text === "string" && m.text.trim())
            .slice(-limit)
            .map((m) => ({
                role: m.role === "user" ? "user" : "model",
                text: m.text.trim(),
            }));
    }

    async function fetchAndRenderSuggestions(sessionId, botMsgIndex, followupWrap) {
        if (followupWrap) {
            followupWrap.innerHTML =
                '<span class="skeleton-pill"></span><span class="skeleton-pill"></span><span class="skeleton-pill"></span>';
            followupWrap.className = "followup-skeleton";
            followupWrap.hidden = false;
        }
        try {
            const recentHistory = getConversationHistoryForApi(sessionId, {
                excludeTrailingUser: false,
                limit: 4,
            });
            const res = await fetch("/suggest", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ session_id: sessionId, history: recentHistory }),
            });
            if (!res.ok) {
                if (followupWrap) {
                    followupWrap.innerHTML = "";
                    followupWrap.hidden = true;
                    followupWrap.className = "followup-chips";
                }
                return;
            }
            const data = await res.json();
            const list = Array.isArray(data.suggestions) ? data.suggestions : [];
            if (!list.length) {
                if (followupWrap) {
                    followupWrap.innerHTML = "";
                    followupWrap.hidden = true;
                    followupWrap.className = "followup-chips";
                }
                return;
            }

            const chat = chats.find((c) => c.id === sessionId);
            if (chat && chat.messages[botMsgIndex]) {
                chat.messages[botMsgIndex].suggestions = list;
                saveStorageState();
            }
            if (sessionId === activeSessionId && followupWrap) {
                followupWrap.className = "followup-chips";
                renderFollowupChips(followupWrap, list);
                if (!userScrolledUp) scrollToBottom(false);
            }
        } catch (err) {
            if (followupWrap) {
                followupWrap.innerHTML = "";
                followupWrap.hidden = true;
                followupWrap.className = "followup-chips";
            }
        }
    }

    async function sendMessage(
        rawText,
        { skipUserAppend = false, replaceLast = false, attachmentOverride = undefined } = {}
    ) {
        const message = rawText.trim();
        if (!message || isGenerating) return;

        hideToast();
        showChatView();

        chatThread.querySelectorAll(".followup-chips").forEach((el) => {
            el.hidden = true;
        });

        const targetSessionId = activeSessionId;
        const userTimestamp = new Date().toISOString();
        const usedAttachment =
            attachmentOverride !== undefined ? attachmentOverride : pendingAttachment;

        if (!skipUserAppend) {
            const userMsgObj = {
                role: "user",
                text: message,
                timestamp: userTimestamp,
                attachmentName: usedAttachment ? usedAttachment.name : "",
                attachment: usedAttachment || null,
            };
            upsertMessage(targetSessionId, userMsgObj);
            clearAttachment();
            renderActiveConversation();
        }

        const payload = {
            message,
            session_id: targetSessionId,
            mode: selectedMode,
            replace_last: replaceLast,
            history: getConversationHistoryForApi(targetSessionId, {
                excludeTrailingUser: true,
                limit: 20,
            }),
        };
        if (usedAttachment) {
            payload.attachment = usedAttachment;
        }
        if (studentData.hasData()) {
            payload.student_context = studentData.getSummary();
        }

        const botElements = createBotMessageElement({ pending: true });
        chatThread.appendChild(botElements.article);
        scrollToBottom(true);

        setGeneratingState(true);
        activeAbortController = new AbortController();
        const signal = activeAbortController.signal;

        let accumulatedText = "";
        let finalTimestamp = "";
        let finalModel = "";
        let finalSources = [];

        try {
            const notesSubjectId = selectedNotesScope || "";
            if (notesSubjectId) {
                const notesItems = studentData.getSubjectNotesItems(notesSubjectId);
                if (!notesItems.length) {
                    throw new Error("No notes saved for that subject yet.");
                }
                const res = await fetch("/notes/ask", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ question: message, notes: notesItems }),
                    signal,
                });
                let data = {};
                try {
                    data = await res.json();
                } catch (err) {
                    data = {};
                }
                if (!res.ok) {
                    throw new Error(friendlyHttpErrorMessage(res.status, data.error));
                }
                accumulatedText = data.answer || "";
                finalTimestamp = data.timestamp || new Date().toISOString();
                finalModel = data.model || "";
                finalSources = Array.isArray(data.sources) ? data.sources : [];
            } else {
                try {
                    const doneData = await streamChat(payload, signal, (token) => {
                        accumulatedText += token;
                        renderMarkdownInto(botElements.content, accumulatedText, {
                            highlightCode: false,
                        });
                        if (!userScrolledUp) {
                            scrollToBottom(false);
                        }
                    });
                    finalTimestamp = doneData.timestamp || new Date().toISOString();
                    finalModel = doneData.model || "";
                } catch (streamErr) {
                    if (streamErr.name === "AbortError" || streamErr.noFallback) {
                        throw streamErr;
                    }
                    accumulatedText = "";
                    const fallbackData = await fallbackToStandardChat(payload, signal);
                    accumulatedText = fallbackData.reply || "";
                    finalTimestamp = fallbackData.timestamp || new Date().toISOString();
                    finalModel = fallbackData.model || "";
                }
            }

            if (accumulatedText.trim()) {
                renderMarkdownInto(botElements.content, accumulatedText, { highlightCode: true });
                if (finalSources.length) {
                    renderSourceChips(botElements.sourcesWrap, finalSources);
                }
                botElements.timeEl.textContent = formatTime(finalTimestamp);
                botElements.actions.hidden = false;

                if (finalModel) {
                    if (modelPillText) modelPillText.textContent = finalModel;
                    if (aboutModelName) aboutModelName.textContent = finalModel;
                }

                const botIdx = upsertMessage(targetSessionId, {
                    role: "bot",
                    text: accumulatedText,
                    timestamp: finalTimestamp,
                    model: finalModel,
                    sources: finalSources,
                });
                botElements.bindActionState(targetSessionId, botIdx, accumulatedText);

                speakText(accumulatedText);
                if (studentData.getState().suggestEnabled && !notesSubjectId) {
                    fetchAndRenderSuggestions(targetSessionId, botIdx, botElements.followupWrap);
                }
            } else {
                botElements.article.remove();
            }
        } catch (err) {
            if (err.name === "AbortError") {
                if (accumulatedText.trim()) {
                    const stoppedTs = new Date().toISOString();
                    renderMarkdownInto(botElements.content, accumulatedText, {
                        highlightCode: true,
                    });
                    botElements.timeEl.textContent = formatTime(stoppedTs);
                    botElements.actions.hidden = false;
                    const botIdx = upsertMessage(targetSessionId, {
                        role: "bot",
                        text: accumulatedText,
                        timestamp: stoppedTs,
                        model: finalModel,
                    });
                    botElements.bindActionState(targetSessionId, botIdx, accumulatedText);
                } else {
                    botElements.article.remove();
                }
            } else {
                botElements.article.remove();
                const msgText =
                    err instanceof TypeError
                        ? "Unable to reach the StudentBot server. Make sure it's running."
                        : err.message || "Something went wrong. Please retry.";
                showToast(msgText, { retryPayload: payload });
            }
        } finally {
            activeAbortController = null;
            setGeneratingState(false);
            if (!userScrolledUp) {
                scrollToBottom(false);
            }
        }
    }

    /* ----------------------------------------------------------------------
       My Dashboard (Overview, Attendance, CGPA, Exams & Tasks, Focus, Profile)
       ---------------------------------------------------------------------- */
    function renderBarChart(container, daily7Days) {
        if (!container) return;
        container.innerHTML = "";
        const maxMins = Math.max(30, ...daily7Days.map((d) => d.minutes));

        daily7Days.forEach((day) => {
            const col = document.createElement("div");
            col.className = "focus-bar-col";

            const val = document.createElement("span");
            val.className = "focus-bar-val";
            val.textContent = day.minutes > 0 ? `${day.minutes}` : "";

            const track = document.createElement("div");
            track.className = "focus-bar-track";

            const bar = document.createElement("div");
            bar.className = "focus-bar";
            if (day.minutes <= 0) {
                bar.classList.add("is-empty");
                bar.style.height = "4px";
            } else {
                bar.style.height = `${Math.max(8, Math.round((day.minutes / maxMins) * 100))}%`;
            }
            bar.title = `${day.date}: ${day.minutes} min`;

            const lbl = document.createElement("span");
            lbl.className = "focus-bar-day";
            lbl.textContent = day.label;

            track.appendChild(bar);
            col.appendChild(val);
            col.appendChild(track);
            col.appendChild(lbl);
            container.appendChild(col);
        });
    }

    function populateSubjectAndTaskDropdowns() {
        const state = studentData.getState();

        [
            examSubjectSelect,
            taskSubjectSelect,
            focusSubjectSelect,
            noteSubjectSelect,
            quizSubjectSelect,
            fcSubjectSelect,
        ].forEach((sel) => {
            if (!sel) return;
            const prev = sel.value;
            sel.innerHTML = "";
            const blank = document.createElement("option");
            blank.value = "";
            if (sel === focusSubjectSelect) {
                blank.textContent = "General study";
            } else if (sel === quizSubjectSelect || sel === fcSubjectSelect) {
                blank.textContent = "All saved notes";
            } else {
                blank.textContent = "No subject";
            }
            sel.appendChild(blank);

            state.subjects.forEach((subj) => {
                const opt = document.createElement("option");
                opt.value = subj.id;
                opt.textContent = subj.name;
                sel.appendChild(opt);
            });
            if (Array.from(sel.options).some((o) => o.value === prev)) {
                sel.value = prev;
            }
        });

        renderChatNotesDropdown();

        if (quickQuizChip) {
            const firstWithNotes = state.subjects.find((s) => studentData.getSubjectNotesText(s.id));
            const targetSubj = firstWithNotes || state.subjects[0];
            quickQuizChip.setAttribute("data-subject-id", targetSubj ? targetSubj.id : "");
        }

        if (focusTaskSelect) {
            const prevTask = focusTaskSelect.value;
            focusTaskSelect.innerHTML = "";
            const blankTask = document.createElement("option");
            blankTask.value = "";
            blankTask.textContent = "No specific task";
            focusTaskSelect.appendChild(blankTask);

            state.tasks
                .filter((t) => !t.done)
                .forEach((task) => {
                    const opt = document.createElement("option");
                    opt.value = task.id;
                    opt.textContent = task.title;
                    focusTaskSelect.appendChild(opt);
                });

            if (Array.from(focusTaskSelect.options).some((o) => o.value === prevTask)) {
                focusTaskSelect.value = prevTask;
            }
        }
    }

    function renderOverviewTab() {
        const state = studentData.getState();
        const summary = studentData.getSummary();
        const focusStats = studentData.calcFocusStats(state.focusSessions);

        if (dashGreeting) {
            dashGreeting.textContent = state.profile.name
                ? `Welcome back, ${state.profile.name}`
                : "Student Dashboard";
        }
        if (dashSubGreeting) {
            const metaParts = [state.profile.course, state.profile.semester].filter(Boolean);
            dashSubGreeting.textContent = metaParts.length
                ? metaParts.join(" · ")
                : "Set up your profile and subjects to personalize answers.";
        }

        const hasAtt = summary.overallAttendancePct !== null;
        if (statAttendance) {
            statAttendance.textContent = hasAtt ? `${summary.overallAttendancePct}%` : "No data yet";
            statAttendance.classList.toggle("dash-stat-value--empty", !hasAtt);
        }
        if (statAttendanceSub) {
            statAttendanceSub.textContent = state.subjects.length
                ? `${state.subjects.length} subject${state.subjects.length === 1 ? "" : "s"}`
                : "Track your classes";
        }
        if (statAttendanceLink) {
            statAttendanceLink.hidden = hasAtt;
        }

        const hasSemesters = state.semesters.length > 0;
        if (statCgpa) {
            statCgpa.textContent = hasSemesters ? summary.cgpa.current.toFixed(2) : "No data yet";
            statCgpa.classList.toggle("dash-stat-value--empty", !hasSemesters);
        }
        if (statCgpaSub) {
            statCgpaSub.textContent = hasSemesters
                ? `${summary.cgpa.totalCredits} credits`
                : "No semesters yet";
        }
        if (statCgpaLink) {
            statCgpaLink.hidden = hasSemesters;
        }

        const nextExam = summary.upcomingExams[0];
        if (statNextExam) {
            if (!nextExam) {
                statNextExam.textContent = "No data yet";
            } else if (nextExam.daysLeft === 0) {
                statNextExam.textContent = "Today";
            } else if (nextExam.daysLeft === 1) {
                statNextExam.textContent = "1 day";
            } else {
                statNextExam.textContent = `${nextExam.daysLeft}d`;
            }
            statNextExam.classList.toggle("dash-stat-value--empty", !nextExam);
        }
        if (statNextExamSub) {
            statNextExamSub.textContent = nextExam
                ? `${nextExam.title}${nextExam.subject ? ` (${nextExam.subject})` : ""}`
                : "None scheduled";
        }
        if (statNextExamLink) {
            statNextExamLink.hidden = Boolean(nextExam);
        }

        if (statFocusToday) statFocusToday.textContent = `${focusStats.minutesToday}m`;
        if (statFocusStreak) statFocusStreak.textContent = `${focusStats.streakDays}d streak`;
        if (dashWeekTotal) dashWeekTotal.textContent = `${focusStats.minutesThisWeek} min this week`;

        const hasFocusData = state.focusSessions.length > 0;
        if (dashFocusChart) dashFocusChart.hidden = !hasFocusData;
        if (dashFocusEmpty) dashFocusEmpty.hidden = hasFocusData;
        if (hasFocusData) {
            renderBarChart(dashFocusChart, focusStats.daily7Days);
        }

        const dueCards = studentData.getDueFlashcards();
        if (statDueCards) statDueCards.textContent = String(dueCards.length);
        if (statDueCardsSub) {
            statDueCardsSub.textContent =
                dueCards.length > 0 ? "Ready for review today" : "All caught up";
        }

        const hasTakenQuiz = state.quizResults.length > 0;
        if (overviewWeakTopicsCard) {
            overviewWeakTopicsCard.hidden = !hasTakenQuiz;
        }
        if (overviewWeakTopicsList && hasTakenQuiz) {
            overviewWeakTopicsList.innerHTML = "";
            const weak = studentData.getWeakTopics();
            if (!weak.length) {
                const okSpan = document.createElement("span");
                okSpan.className = "tool-muted";
                okSpan.textContent = "No weak topics flagged";
                overviewWeakTopicsList.appendChild(okSpan);
            } else {
                weak.slice(0, 5).forEach((topic) => {
                    const pill = document.createElement("span");
                    pill.className = "weak-topic-pill";
                    pill.textContent = topic;
                    overviewWeakTopicsList.appendChild(pill);
                });
            }
        }

        if (dashTodayTasks) {
            dashTodayTasks.innerHTML = "";
            const pending = state.tasks.filter((t) => !t.done);
            if (dashTasksEmpty) dashTasksEmpty.hidden = pending.length > 0;

            pending.slice(0, 6).forEach((task) => {
                const li = document.createElement("li");
                li.className = "dash-item-row";

                const main = document.createElement("div");
                main.className = "dash-item-main";

                const cb = document.createElement("input");
                cb.type = "checkbox";
                cb.className = "dash-task-check";
                cb.checked = task.done;
                cb.setAttribute("aria-label", `Mark ${task.title} complete`);
                cb.addEventListener("change", () => {
                    studentData.updateTask(task.id, { done: cb.checked });
                });

                const textWrap = document.createElement("div");
                textWrap.className = "dash-item-text";

                const titleEl = document.createElement("span");
                titleEl.className = "dash-item-title";
                titleEl.textContent = task.title;

                const subjName = studentData.getSubjectName(task.subjectId);
                const subParts = [subjName, task.dueDate].filter(Boolean);
                if (subParts.length) {
                    const subEl = document.createElement("span");
                    subEl.className = "dash-item-sub";
                    subEl.textContent = subParts.join(" · ");
                    textWrap.appendChild(titleEl);
                    textWrap.appendChild(subEl);
                } else {
                    textWrap.appendChild(titleEl);
                }

                main.appendChild(cb);
                main.appendChild(textWrap);
                li.appendChild(main);
                dashTodayTasks.appendChild(li);
            });
        }
    }

    function renderAttendanceTab() {
        const state = studentData.getState();
        if (!attendanceSubjectList) return;
        attendanceSubjectList.innerHTML = "";
        if (attendanceEmpty) attendanceEmpty.hidden = state.subjects.length > 0;

        state.subjects.forEach((subj) => {
            const stats = studentData.calcSubjectAttendance(subj);

            const card = document.createElement("div");
            card.className = "attendance-subject-card";

            const top = document.createElement("div");
            top.className = "attendance-subject-card__top";

            const nameSpan = document.createElement("span");
            nameSpan.className = "attendance-subject-name";
            nameSpan.textContent = subj.name;

            const meta = document.createElement("div");
            meta.className = "attendance-subject-meta";

            const pctSpan = document.createElement("span");
            pctSpan.className = "attendance-pct-big";
            pctSpan.textContent = stats.hasClasses ? `${stats.attendancePct.toFixed(1)}%` : "0%";
            pctSpan.title = `Target ${subj.targetPct || 75}%`;

            const delBtn = document.createElement("button");
            delBtn.type = "button";
            delBtn.className = "cgpa-remove-btn";
            delBtn.setAttribute("aria-label", `Delete ${subj.name}`);
            delBtn.innerHTML = DELETE_ICON_SVG;
            delBtn.addEventListener("click", () => studentData.deleteSubject(subj.id));

            meta.appendChild(pctSpan);
            meta.appendChild(delBtn);
            top.appendChild(nameSpan);
            top.appendChild(meta);

            const barTrack = document.createElement("div");
            barTrack.className = "attendance-bar-track";
            const barFill = document.createElement("div");
            barFill.className = "attendance-bar-fill";
            barFill.style.width = `${Math.min(100, stats.attendancePct)}%`;
            const barMarker = document.createElement("div");
            barMarker.className = "attendance-bar-marker";
            barMarker.style.left = `${subj.targetPct || 75}%`;
            barTrack.appendChild(barFill);
            barTrack.appendChild(barMarker);

            const controls = document.createElement("div");
            controls.className = "attendance-subject-controls";

            const attGrp = document.createElement("label");
            attGrp.className = "att-num-group";
            attGrp.textContent = "Attended";
            const attInput = document.createElement("input");
            attInput.type = "number";
            attInput.min = "0";
            attInput.className = "att-num-input";
            attInput.value = String(subj.attended);
            attInput.addEventListener("change", () => {
                studentData.updateSubject(subj.id, { attended: attInput.value });
            });
            attGrp.appendChild(attInput);

            const totGrp = document.createElement("label");
            totGrp.className = "att-num-group";
            totGrp.textContent = "Total";
            const totInput = document.createElement("input");
            totInput.type = "number";
            totInput.min = "0";
            totInput.className = "att-num-input";
            totInput.value = String(subj.total);
            totInput.addEventListener("change", () => {
                studentData.updateSubject(subj.id, { total: totInput.value });
            });
            totGrp.appendChild(totInput);

            const plusAttBtn = document.createElement("button");
            plusAttBtn.type = "button";
            plusAttBtn.className = "att-mini-btn";
            plusAttBtn.textContent = "+1 Attended";
            plusAttBtn.addEventListener("click", () => {
                studentData.updateSubject(subj.id, {
                    attended: subj.attended + 1,
                    total: subj.total + 1,
                });
            });

            const plusMissBtn = document.createElement("button");
            plusMissBtn.type = "button";
            plusMissBtn.className = "att-mini-btn";
            plusMissBtn.textContent = "+1 Missed";
            plusMissBtn.addEventListener("click", () => {
                studentData.updateSubject(subj.id, {
                    total: subj.total + 1,
                });
            });

            controls.appendChild(attGrp);
            controls.appendChild(totGrp);
            controls.appendChild(plusAttBtn);
            controls.appendChild(plusMissBtn);

            const statusEl = document.createElement("p");
            statusEl.className = "attendance-status";
            if (stats.isSafe === true) {
                statusEl.classList.add("attendance-status--safe");
            } else if (stats.isSafe === false) {
                statusEl.classList.add("attendance-status--warn");
            }
            statusEl.textContent = stats.status;

            card.appendChild(top);
            card.appendChild(barTrack);
            card.appendChild(controls);
            card.appendChild(statusEl);
            attendanceSubjectList.appendChild(card);
        });
    }

    function renderCgpaTab() {
        const state = studentData.getState();
        const cgpaStats = studentData.calcCgpa(state.semesters);

        if (cgpaValue) cgpaValue.textContent = cgpaStats.cgpa.toFixed(2);
        if (cgpaCreditsSummary) {
            cgpaCreditsSummary.textContent = `Total credits: ${cgpaStats.totalCredits} · ${state.semesters.length} semester${state.semesters.length === 1 ? "" : "s"}`;
        }
        if (cgpaRingCircle) {
            const ratio = Math.max(0, Math.min(1, cgpaStats.cgpa / 10));
            cgpaRingCircle.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - ratio));
        }

        if (semesterList) {
            semesterList.innerHTML = "";
            if (semesterEmpty) semesterEmpty.hidden = state.semesters.length > 0;

            state.semesters.forEach((sem) => {
                const row = document.createElement("div");
                row.className = "sem-row";

                const lblInput = document.createElement("input");
                lblInput.type = "text";
                lblInput.className = "tool-input";
                lblInput.value = sem.label;
                lblInput.setAttribute("aria-label", "Semester label");
                lblInput.addEventListener("change", () => {
                    studentData.updateSemester(sem.id, { label: lblInput.value });
                });

                const sgpaInput = document.createElement("input");
                sgpaInput.type = "number";
                sgpaInput.min = "0";
                sgpaInput.max = "10";
                sgpaInput.step = "0.01";
                sgpaInput.className = "tool-input";
                sgpaInput.value = String(sem.sgpa);
                sgpaInput.setAttribute("aria-label", "Semester SGPA");
                sgpaInput.addEventListener("change", () => {
                    studentData.updateSemester(sem.id, { sgpa: sgpaInput.value });
                });

                const crInput = document.createElement("input");
                crInput.type = "number";
                crInput.min = "0.5";
                crInput.step = "0.5";
                crInput.className = "tool-input";
                crInput.value = String(sem.credits);
                crInput.setAttribute("aria-label", "Semester credits");
                crInput.addEventListener("change", () => {
                    studentData.updateSemester(sem.id, { credits: crInput.value });
                });

                const delBtn = document.createElement("button");
                delBtn.type = "button";
                delBtn.className = "cgpa-remove-btn";
                delBtn.setAttribute("aria-label", `Remove ${sem.label}`);
                delBtn.innerHTML = DELETE_ICON_SVG;
                delBtn.addEventListener("click", () => studentData.deleteSemester(sem.id));

                row.appendChild(lblInput);
                row.appendChild(sgpaInput);
                row.appendChild(crInput);
                row.appendChild(delBtn);
                semesterList.appendChild(row);
            });
        }

        if (targetCgpaInput && document.activeElement !== targetCgpaInput) {
            targetCgpaInput.value = String(state.targetCgpa);
        }
        if (nextSemCreditsInput && document.activeElement !== nextSemCreditsInput) {
            nextSemCreditsInput.value = String(state.nextSemCredits);
        }

        if (targetCgpaResult) {
            if (!state.semesters.length) {
                targetCgpaResult.textContent = "Add at least one semester to plan your target";
            } else {
                const targetVal = Number(targetCgpaInput ? targetCgpaInput.value : state.targetCgpa) || 0;
                const nextCrVal = Number(nextSemCreditsInput ? nextSemCreditsInput.value : state.nextSemCredits) || 20;
                const calc = studentData.calcTargetSgpa(state.semesters, targetVal, nextCrVal);

                if (!calc.possible) {
                    targetCgpaResult.textContent = `Not possible in 1 semester (would require ${calc.rawNeeded.toFixed(2)} SGPA > 10.00).`;
                } else if (calc.alreadyMet) {
                    targetCgpaResult.textContent = `Target ${targetVal.toFixed(2)} CGPA is already secured even with 0.00 SGPA.`;
                } else {
                    targetCgpaResult.textContent = `You need ${calc.neededSgpa.toFixed(2)} SGPA next semester (${nextCrVal} credits) to hit ${targetVal.toFixed(2)} CGPA.`;
                }
            }
        }
    }

    function renderExamsAndTasksTab() {
        const state = studentData.getState();

        if (examList) {
            examList.innerHTML = "";
            const sortedExams = [...state.exams].sort((a, b) => a.date.localeCompare(b.date));
            if (examEmpty) examEmpty.hidden = sortedExams.length > 0;

            sortedExams.forEach((exam) => {
                const li = document.createElement("li");
                li.className = "dash-item-row";

                const main = document.createElement("div");
                main.className = "dash-item-main";

                const textWrap = document.createElement("div");
                textWrap.className = "dash-item-text";

                const titleEl = document.createElement("span");
                titleEl.className = "dash-item-title";
                titleEl.textContent = exam.title;

                const subjName = studentData.getSubjectName(exam.subjectId);
                const subEl = document.createElement("span");
                subEl.className = "dash-item-sub";
                subEl.textContent = [subjName, exam.date].filter(Boolean).join(" · ");

                textWrap.appendChild(titleEl);
                textWrap.appendChild(subEl);
                main.appendChild(textWrap);

                const days = diffCalendarDays(exam.date);
                const badge = document.createElement("span");
                badge.className = "dash-countdown-badge";
                if (days === null) {
                    badge.textContent = exam.date;
                } else if (days === 0) {
                    badge.textContent = "Today";
                } else if (days === 1) {
                    badge.textContent = "Tomorrow";
                } else if (days > 1) {
                    badge.textContent = `in ${days}d`;
                } else {
                    badge.textContent = `${Math.abs(days)}d ago`;
                }

                const delBtn = document.createElement("button");
                delBtn.type = "button";
                delBtn.className = "cgpa-remove-btn";
                delBtn.setAttribute("aria-label", `Delete ${exam.title}`);
                delBtn.innerHTML = DELETE_ICON_SVG;
                delBtn.addEventListener("click", () => studentData.deleteExam(exam.id));

                li.appendChild(main);
                li.appendChild(badge);
                li.appendChild(delBtn);
                examList.appendChild(li);
            });
        }

        if (taskList) {
            taskList.innerHTML = "";
            if (taskEmpty) taskEmpty.hidden = state.tasks.length > 0;

            state.tasks.forEach((task) => {
                const li = document.createElement("li");
                li.className = "dash-item-row";

                const main = document.createElement("div");
                main.className = "dash-item-main";

                const cb = document.createElement("input");
                cb.type = "checkbox";
                cb.className = "dash-task-check";
                cb.checked = task.done;
                cb.setAttribute("aria-label", `Toggle ${task.title}`);
                cb.addEventListener("change", () => {
                    studentData.updateTask(task.id, { done: cb.checked });
                });

                const textWrap = document.createElement("div");
                textWrap.className = "dash-item-text";

                const titleEl = document.createElement("span");
                titleEl.className = `dash-item-title${task.done ? " is-done" : ""}`;
                titleEl.textContent = task.title;

                const subjName = studentData.getSubjectName(task.subjectId);
                const subText = [subjName, task.dueDate].filter(Boolean).join(" · ");
                textWrap.appendChild(titleEl);
                if (subText) {
                    const subEl = document.createElement("span");
                    subEl.className = "dash-item-sub";
                    subEl.textContent = subText;
                    textWrap.appendChild(subEl);
                }

                main.appendChild(cb);
                main.appendChild(textWrap);

                if (!task.done) {
                    const focusBtn = document.createElement("button");
                    focusBtn.type = "button";
                    focusBtn.className = "att-mini-btn";
                    focusBtn.textContent = "Start focus";
                    focusBtn.addEventListener("click", () => {
                        startFocusForTask(task);
                    });
                    li.appendChild(main);
                    li.appendChild(focusBtn);
                } else {
                    li.appendChild(main);
                }

                const delBtn = document.createElement("button");
                delBtn.type = "button";
                delBtn.className = "cgpa-remove-btn";
                delBtn.setAttribute("aria-label", `Delete ${task.title}`);
                delBtn.innerHTML = DELETE_ICON_SVG;
                delBtn.addEventListener("click", () => studentData.deleteTask(task.id));

                li.appendChild(delBtn);
                taskList.appendChild(li);
            });
        }
    }

    function renderNotesTab() {
        const state = studentData.getState();
        const usedBytes = studentData.getStorageByteSize();
        if (notesStorageMeter) {
            const kb = Math.round(usedBytes / 1024);
            notesStorageMeter.textContent = `${kb} KB / 1500 KB`;
        }
        if (notesStorageBar) {
            const pct = Math.min(100, Math.round((usedBytes / MAX_STUDENT_DATA_BYTES) * 100));
            notesStorageBar.style.width = `${pct}%`;
        }
        if (chatWithNotesBtn) {
            chatWithNotesBtn.hidden = state.notes.length === 0;
        }
        if (!notesList) return;
        notesList.innerHTML = "";
        if (notesEmpty) notesEmpty.hidden = state.notes.length > 0;

        state.notes.forEach((note) => {
            const li = document.createElement("li");
            li.className = "dash-item-row";

            const main = document.createElement("div");
            main.className = "dash-item-main";

            const textWrap = document.createElement("div");
            textWrap.className = "dash-item-text";

            const cardHead = document.createElement("div");
            cardHead.className = "note-card-head";

            const titleEl = document.createElement("span");
            titleEl.className = "dash-item-title";
            titleEl.textContent = note.title;

            const subjName = studentData.getSubjectName(note.subjectId) || "General";
            const subjChip = document.createElement("span");
            subjChip.className = "note-subject-chip";
            subjChip.textContent = subjName;

            cardHead.appendChild(titleEl);
            cardHead.appendChild(subjChip);

            const subParts = [];
            if (note.fileName) subParts.push(note.fileName);
            if (note.pageCount) {
                subParts.push(`${note.pageCount} ${note.pageCount === 1 ? "page" : "pages"}`);
            }
            subParts.push(`${note.content.length.toLocaleString()} chars`);
            if (note.content.length > MAX_NOTES_CONTEXT_CHARS) {
                subParts.push("Truncated to 30k in chat");
            }

            const subEl = document.createElement("span");
            subEl.className = "dash-item-sub";
            subEl.textContent = subParts.join(" · ");

            const flatSnippet = note.content.replace(/\s+/g, " ").trim();
            const previewEl = document.createElement("span");
            previewEl.className = "dash-item-preview";
            previewEl.textContent =
                flatSnippet.length > 140 ? `${flatSnippet.slice(0, 140)}…` : flatSnippet;

            textWrap.appendChild(cardHead);
            textWrap.appendChild(subEl);
            if (flatSnippet) textWrap.appendChild(previewEl);
            main.appendChild(textWrap);

            const delBtn = document.createElement("button");
            delBtn.type = "button";
            delBtn.className = "cgpa-remove-btn";
            delBtn.setAttribute("aria-label", `Delete note ${note.title}`);
            delBtn.innerHTML = DELETE_ICON_SVG;
            delBtn.addEventListener("click", () => studentData.deleteNote(note.id));

            li.appendChild(main);
            li.appendChild(delBtn);
            notesList.appendChild(li);
        });
    }

    function renderQuizHistoryUI() {
        const results = studentData.getState().quizResults;
        if (!quizHistoryList) return;
        quizHistoryList.innerHTML = "";
        if (quizHistoryEmpty) quizHistoryEmpty.hidden = results.length > 0;

        results.slice(0, 8).forEach((q) => {
            const li = document.createElement("li");
            li.className = "dash-item-row";

            const main = document.createElement("div");
            main.className = "dash-item-main";
            const textWrap = document.createElement("div");
            textWrap.className = "dash-item-text";

            const titleEl = document.createElement("span");
            titleEl.className = "dash-item-title";
            titleEl.textContent = `${q.subjectName}: ${q.score}/${q.total}`;

            const subEl = document.createElement("span");
            subEl.className = "dash-item-sub";
            subEl.textContent = q.weakTopics && q.weakTopics.length
                ? `${q.date} · Weak: ${q.weakTopics.join(", ")}`
                : `${q.date} · No weak topics`;

            textWrap.appendChild(titleEl);
            textWrap.appendChild(subEl);
            main.appendChild(textWrap);
            li.appendChild(main);
            quizHistoryList.appendChild(li);
        });
    }

    // Flashcard review state
    let fcFlipped = false;
    let fcHasFlippedOnce = false;
    let fcTotalInRound = 0;

    function renderFlashcardsTab() {
        const due = studentData.getDueFlashcards();
        if (!fcStage || !fcEmptyState) return;

        if (!due.length) {
            fcTotalInRound = 0;
            if (fcDueCountLabel) fcDueCountLabel.textContent = "0 due";
            fcStage.hidden = true;
            fcEmptyState.hidden = false;
            return;
        }

        if (fcTotalInRound < due.length) {
            fcTotalInRound = due.length;
        }
        const currentNumber = fcTotalInRound - due.length + 1;
        if (fcDueCountLabel) {
            fcDueCountLabel.textContent = `${currentNumber} of ${fcTotalInRound} due`;
        }

        const current = due[0];
        fcStage.hidden = false;
        fcEmptyState.hidden = true;
        if (fcBoxBadge) fcBoxBadge.textContent = `Box ${current.box || 1}`;
        if (fcTopicLabel) {
            const subj = studentData.getSubjectName(current.subjectId);
            fcTopicLabel.textContent = subj ? `${subj} · ${current.topic}` : current.topic;
        }
        if (fcSideLabel) {
            fcSideLabel.textContent = fcFlipped ? "BACK" : "FRONT";
            fcSideLabel.hidden = fcHasFlippedOnce;
        }
        if (fcFlipHint) {
            fcFlipHint.hidden = fcHasFlippedOnce;
        }
        if (fcCardText) fcCardText.textContent = fcFlipped ? current.back : current.front;
    }

    function renderFocusStatsUI() {
        const state = studentData.getState();
        const stats = studentData.calcFocusStats(state.focusSessions);
        if (focusTodayTotal) focusTodayTotal.textContent = `${stats.minutesToday}m`;
        if (focusStreakValue) focusStreakValue.textContent = `${stats.streakDays}d`;
        const hasFocusData = state.focusSessions.length > 0;
        if (focusWeeklyChart) focusWeeklyChart.hidden = !hasFocusData;
        if (focusWeeklyEmpty) focusWeeklyEmpty.hidden = hasFocusData;
        if (hasFocusData) {
            renderBarChart(focusWeeklyChart, stats.daily7Days);
        }
    }

    function renderProfileTab() {
        const state = studentData.getState();
        const p = state.profile;
        if (profileNameInput && document.activeElement !== profileNameInput) {
            profileNameInput.value = p.name || "";
        }
        if (profileCourseInput && document.activeElement !== profileCourseInput) {
            profileCourseInput.value = p.course || "";
        }
        if (profileSemesterInput && document.activeElement !== profileSemesterInput) {
            profileSemesterInput.value = p.semester || "";
        }
        if (suggestToggleCheckbox) {
            suggestToggleCheckbox.checked = Boolean(state.suggestEnabled);
        }
    }

    function syncComposerActiveChips() {
        const hasMode = selectedMode && selectedMode !== "Normal";
        if (modeActiveChip && modeActiveLabel) {
            modeActiveLabel.textContent = selectedMode;
            modeActiveChip.hidden = !hasMode;
        }
        const hasNotes = Boolean(notesActiveChip && !notesActiveChip.hidden);
        const hasAttachment = Boolean(attachmentChip && !attachmentChip.hidden);
        if (composerActiveChips) {
            composerActiveChips.hidden = !(hasMode || hasNotes || hasAttachment);
        }
        if (composerToolsBtn) {
            composerToolsBtn.classList.toggle("has-active-tool", Boolean(hasMode || hasNotes));
        }
        if (composerToolsPopover && !composerToolsPopover.hidden) {
            window.requestAnimationFrame(positionToolsPopover);
        }
    }

    function positionToolsPopover() {
        if (!composerToolsPopover || composerToolsPopover.hidden || !composerToolsBtn) return;
        const vw = window.innerWidth || 1024;
        const vh = window.innerHeight || 768;

        if (vw <= 600 && chatForm && typeof chatForm.getBoundingClientRect === "function") {
            const formRect = chatForm.getBoundingClientRect();
            const gap = 8;
            const availAbove = Math.max(140, Math.floor(formRect.top - gap - 12));
            const maxH = Math.min(Math.round(vh * 0.6), availAbove);
            composerToolsPopover.style.left = "8px";
            composerToolsPopover.style.right = "8px";
            composerToolsPopover.style.top = "auto";
            composerToolsPopover.style.bottom = `${Math.max(8, Math.round(vh - formRect.top + gap))}px`;
            composerToolsPopover.style.maxHeight = `${maxH}px`;
            return;
        }

        if (typeof composerToolsBtn.getBoundingClientRect !== "function") return;
        const btnRect = composerToolsBtn.getBoundingClientRect();
        const gap = 8;
        const margin = 8;
        const maxH = Math.min(Math.round(vh * 0.6), Math.max(160, vh - margin * 2));
        const popW = Math.min(284, vw - margin * 2);
        const clampedLeft = Math.max(margin, Math.min(btnRect.left, vw - popW - margin));
        const availAbove = Math.max(0, btnRect.top - gap - margin);
        const availBelow = Math.max(0, vh - btnRect.bottom - gap - margin);
        const naturalH = Math.min(composerToolsPopover.scrollHeight || 280, maxH);

        composerToolsPopover.style.right = "auto";
        composerToolsPopover.style.left = `${Math.round(clampedLeft)}px`;

        if (availAbove >= Math.min(naturalH, 180) || availAbove >= availBelow) {
            composerToolsPopover.style.top = "auto";
            composerToolsPopover.style.bottom = `${Math.max(margin, Math.round(vh - btnRect.top + gap))}px`;
            composerToolsPopover.style.maxHeight = `${Math.max(120, Math.min(maxH, Math.floor(availAbove)))}px`;
        } else {
            composerToolsPopover.style.bottom = "auto";
            composerToolsPopover.style.top = `${Math.round(btnRect.bottom + gap)}px`;
            composerToolsPopover.style.maxHeight = `${Math.max(120, Math.min(maxH, Math.floor(availBelow)))}px`;
        }
    }

    function setToolsPopoverOpen(isOpen, { restoreFocus = false } = {}) {
        if (!composerToolsPopover || !composerToolsBtn) return;
        const wasOpen = !composerToolsPopover.hidden;
        composerToolsPopover.hidden = !isOpen;
        if (toolsPopoverBackdrop) toolsPopoverBackdrop.hidden = !isOpen;
        root.classList.toggle("tools-popover-open", Boolean(isOpen));
        composerToolsBtn.setAttribute("aria-expanded", String(isOpen));

        if (isOpen) {
            setExportMenuOpen(false);
            clearSidebarPeekTimers();
            setSidebarPeek(false);
            window.requestAnimationFrame(positionToolsPopover);
        } else if (wasOpen && restoreFocus) {
            composerToolsBtn.focus();
        }
    }

    function setNotesDropdownOpen(isOpen, opts = {}) {
        setToolsPopoverOpen(isOpen, opts);
    }

    function setSelectedMode(modeValue) {
        selectedMode = modeValue || "Normal";
        if (modeSelector) {
            modeSelector.querySelectorAll(".mode-option").forEach((other) => {
                const active = (other.getAttribute("data-mode") || "Normal") === selectedMode;
                other.classList.toggle("is-active", active);
                other.setAttribute("aria-checked", String(active));
            });
        }
        syncComposerActiveChips();
    }

    function setSelectedNotesScope(scopeValue) {
        selectedNotesScope = scopeValue || "";
        pendingChatNotesScope[activeSessionId] = selectedNotesScope;
        const activeChat = getActiveChat();
        if (activeChat) {
            activeChat.notesScope = selectedNotesScope;
            saveStorageState();
        }
        renderChatNotesDropdown();
    }

    function getNotesScopeEntries() {
        const state = studentData.getState();
        const entries = [];
        state.subjects.forEach((subj) => {
            const count = state.notes.filter((n) => n.subjectId === subj.id).length;
            if (count > 0) {
                entries.push({ value: subj.id, name: subj.name, count });
            }
        });
        const generalCount = state.notes.filter((n) => !n.subjectId).length;
        if (generalCount > 0) {
            entries.push({ value: "__general__", name: "General", count: generalCount });
        }
        return entries;
    }

    function renderChatNotesDropdown() {
        if (!chatNotesMenu) return;
        const state = studentData.getState();
        const entries = getNotesScopeEntries();
        const validValues = new Set(["", ...entries.map((e) => e.value)]);
        if (entries.length >= 2) {
            validValues.add("__all__");
        }

        if (selectedNotesScope && !validValues.has(selectedNotesScope)) {
            selectedNotesScope = "";
            pendingChatNotesScope[activeSessionId] = "";
            const activeChat = getActiveChat();
            if (activeChat) {
                activeChat.notesScope = "";
                saveStorageState();
            }
        }

        const options = [{ value: "", label: "Use notes: Off" }];
        entries.forEach((e) => {
            const unit = e.count === 1 ? "note" : "notes";
            options.push({
                value: e.value,
                label: `Use notes: ${e.name} (${e.count} ${unit})`,
            });
        });
        if (entries.length >= 2) {
            const totalNotes = state.notes.length;
            options.push({
                value: "__all__",
                label: `Use notes: All subjects (${totalNotes} ${totalNotes === 1 ? "note" : "notes"})`,
            });
        }
        if (state.notes.length === 0) {
            options.push({
                value: "__add__",
                label: "+ Add notes...",
                isAddAction: true,
            });
        }

        chatNotesMenu.innerHTML = "";
        options.forEach((opt) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "notes-dropdown__option";
            if (opt.isAddAction) btn.classList.add("notes-dropdown__option--action");
            const isSelected = !opt.isAddAction && opt.value === selectedNotesScope;
            if (isSelected) btn.classList.add("is-selected");
            btn.setAttribute("role", "option");
            btn.setAttribute("aria-selected", String(isSelected));
            btn.setAttribute("data-notes-scope", opt.value);

            const textSpan = document.createElement("span");
            textSpan.className = "notes-dropdown__option-text";
            textSpan.textContent = opt.label;
            btn.appendChild(textSpan);

            btn.addEventListener("click", () => {
                if (opt.value === "__add__") {
                    setNotesDropdownOpen(false, { restoreFocus: false });
                    setDashboardOpen(true);
                    switchDashboardTab("notes");
                    if (noteTitleInput) {
                        window.setTimeout(() => noteTitleInput.focus(), 60);
                    }
                    return;
                }
                setSelectedNotesScope(opt.value);
                setNotesDropdownOpen(false, { restoreFocus: true });
            });

            chatNotesMenu.appendChild(btn);
        });

        let activeEntryName = "";
        if (selectedNotesScope === "__all__") {
            activeEntryName = "All subjects";
        } else {
            const matched = entries.find((e) => e.value === selectedNotesScope);
            if (matched) {
                activeEntryName = matched.name;
            }
        }

        if (notesActiveChip && notesActiveLabel) {
            if (activeEntryName) {
                const notesMeta = studentData.getSubjectNotesMeta(selectedNotesScope);
                notesActiveLabel.textContent = notesMeta.isTruncated
                    ? `${activeEntryName} notes (first 30k)`
                    : `${activeEntryName} notes`;
                notesActiveChip.hidden = false;
            } else {
                notesActiveChip.hidden = true;
            }
        }
        syncComposerActiveChips();
    }

    function switchDashboardTab(targetKey) {
        toolTabs.forEach((other) => {
            const active = other.getAttribute("data-tool-tab") === targetKey;
            other.classList.toggle("is-active", active);
            other.setAttribute("aria-selected", String(active));
            if (active && dashboardTabsBar && dashboardTabsBar.scrollWidth > dashboardTabsBar.clientWidth) {
                other.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
            }
        });
        Object.entries(toolPanes).forEach(([key, pane]) => {
            if (pane) pane.hidden = key !== targetKey;
        });
        syncNavWithDrawerState();
        window.requestAnimationFrame(updateDashboardTabsFade);
    }

    function startFocusForTask(task) {
        setDashboardOpen(true);
        switchDashboardTab("focus");
        if (focusSubjectSelect && task.subjectId) {
            focusSubjectSelect.value = task.subjectId;
        }
        if (focusTaskSelect && task.id) {
            focusTaskSelect.value = task.id;
        }
        if (focusCompleteTaskPrompt) focusCompleteTaskPrompt.hidden = true;
    }

    function renderDashboard() {
        populateSubjectAndTaskDropdowns();
        renderOverviewTab();
        renderNotesTab();
        renderQuizHistoryUI();
        renderFlashcardsTab();
        renderAttendanceTab();
        renderCgpaTab();
        renderExamsAndTasksTab();
        renderFocusStatsUI();
        renderProfileTab();
    }

    // Shared AI action helpers (Planner & Quiz)
    let activeQuiz = null;
    let activeQuizIndex = 0;
    let activeQuizScore = 0;
    let activeQuizWeakTopics = [];
    let pendingCompletedTaskId = "";

    async function runStudyPlanner() {
        const state = studentData.getState();
        if (!state.subjects.length) {
            setDashboardOpen(true);
            switchDashboardTab("attendance");
            showToast("Add at least one subject first so StudentBot can plan your week.");
            return;
        }

        const summary = studentData.getSummary();
        const hours = Math.max(0.5, Math.min(16, Number(planHoursInput ? planHoursInput.value : 3) || 3));
        if (planWeekBtn) {
            planWeekBtn.disabled = true;
            planWeekBtn.textContent = "Planning...";
        }

        try {
            const res = await fetch("/plan", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    subjects: summary.subjects,
                    exams: summary.upcomingExams,
                    weakTopics: studentData.getWeakTopics(),
                    hoursPerDay: hours,
                    startDate: toLocalDateKey(new Date()),
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(friendlyHttpErrorMessage(res.status, data.error));
            }
            const created = studentData.addPlannedTasks(data.tasks || []);
            if (data.model && modelPillText) modelPillText.textContent = data.model;
            setDashboardOpen(true);
            switchDashboardTab("examsTasks");
            showToast(`Added ${created.length} prioritized study tasks to your plan.`);
        } catch (err) {
            showToast(err.message || "Could not generate study plan.");
        } finally {
            if (planWeekBtn) {
                planWeekBtn.disabled = false;
                planWeekBtn.textContent = "Plan my week";
            }
        }
    }

    function renderQuizQuestion() {
        if (!activeQuiz || !quizRunnerCard) return;
        const q = activeQuiz.questions[activeQuizIndex];
        if (!q) return;

        if (quizGenerateForm) quizGenerateForm.hidden = true;
        if (quizHistorySection) quizHistorySection.hidden = true;
        quizRunnerCard.hidden = false;
        if (quizSummaryCard) quizSummaryCard.hidden = true;
        if (quizProgressLabel) {
            quizProgressLabel.textContent = `Question ${activeQuizIndex + 1} of ${activeQuiz.questions.length}`;
        }
        if (quizTopicBadge) quizTopicBadge.textContent = q.topic || "General";
        if (quizQuestionText) quizQuestionText.textContent = q.question;
        if (quizExplanation) {
            quizExplanation.hidden = true;
            quizExplanation.textContent = "";
        }
        if (quizNextBtn) {
            quizNextBtn.hidden = true;
            quizNextBtn.textContent =
                activeQuizIndex === activeQuiz.questions.length - 1
                    ? "View results"
                    : "Next question";
        }

        if (quizOptionsList) {
            quizOptionsList.innerHTML = "";
            q.options.forEach((optText, idx) => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "quiz-option-btn";
                btn.textContent = `${String.fromCharCode(65 + idx)}. ${optText}`;
                btn.addEventListener("click", () => {
                    const buttons = quizOptionsList.querySelectorAll("button");
                    buttons.forEach((b) => {
                        b.disabled = true;
                    });
                    if (idx === q.answerIndex) {
                        btn.classList.add("is-correct");
                        activeQuizScore += 1;
                    } else {
                        btn.classList.add("is-wrong");
                        if (buttons[q.answerIndex]) {
                            buttons[q.answerIndex].classList.add("is-correct");
                        }
                        if (q.topic && !activeQuizWeakTopics.includes(q.topic)) {
                            activeQuizWeakTopics.push(q.topic);
                        }
                    }
                    if (quizExplanation) {
                        quizExplanation.textContent = q.explanation;
                        quizExplanation.hidden = false;
                    }
                    if (quizNextBtn) quizNextBtn.hidden = false;
                });
                quizOptionsList.appendChild(btn);
            });
        }
    }

    async function generateAndStartQuiz(subjectIdOverride = null) {
        const subjectId =
            subjectIdOverride !== null
                ? subjectIdOverride
                : quizSubjectSelect
                  ? quizSubjectSelect.value
                  : "";
        const notesItems = studentData.getSubjectNotesItems(subjectId);
        if (!notesItems.length) {
            setDashboardOpen(true);
            switchDashboardTab("notes");
            showToast("Add some notes for this subject first to generate a quiz.");
            return;
        }

        const count = Math.max(5, Math.min(10, Number(quizCountInput ? quizCountInput.value : 5) || 5));
        const difficulty = quizDifficultySelect ? quizDifficultySelect.value : "medium";

        if (quizGenerateBtn) {
            quizGenerateBtn.disabled = true;
            quizGenerateBtn.textContent = "Generating...";
        }

        try {
            const res = await fetch("/quiz", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ notes: notesItems, count, difficulty }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(friendlyHttpErrorMessage(res.status, data.error));
            }
            const questions = Array.isArray(data.questions) ? data.questions : [];
            if (!questions.length) throw new Error("No quiz questions returned.");

            if (data.model && modelPillText) modelPillText.textContent = data.model;
            activeQuiz = {
                subjectId,
                subjectName: studentData.getSubjectName(subjectId) || "All Notes",
                questions,
            };
            activeQuizIndex = 0;
            activeQuizScore = 0;
            activeQuizWeakTopics = [];
            renderQuizQuestion();
        } catch (err) {
            showToast(err.message || "Could not generate quiz.");
        } finally {
            if (quizGenerateBtn) {
                quizGenerateBtn.disabled = false;
                quizGenerateBtn.textContent = "Generate Quiz";
            }
        }
    }

    function initDashboard() {
        // Tab switching & edge fade on narrow viewports
        toolTabs.forEach((tab) => {
            tab.addEventListener("click", () => {
                const targetKey = tab.getAttribute("data-tool-tab");
                if (targetKey) switchDashboardTab(targetKey);
            });
        });

        if (dashboardTabsBar) {
            dashboardTabsBar.addEventListener("scroll", updateDashboardTabsFade, { passive: true });
            window.addEventListener("resize", updateDashboardTabsFade);
        }

        document.querySelectorAll("[data-jump-tab]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const targetTab = btn.getAttribute("data-jump-tab");
                if (targetTab) switchDashboardTab(targetTab);
            });
        });

        if (chatWithNotesBtn) {
            chatWithNotesBtn.addEventListener("click", () => {
                const entries = getNotesScopeEntries();
                if (!entries.length) {
                    showToast("Add some notes first.");
                    return;
                }
                const targetScope = entries.length >= 2 ? "__all__" : entries[0].value;
                setSelectedNotesScope(targetScope);
                setDashboardOpen(false);
                if (messageInput) messageInput.focus();
            });
        }

        if (composerToolsBtn) {
            composerToolsBtn.addEventListener("click", (event) => {
                event.stopPropagation();
                setToolsPopoverOpen(composerToolsPopover ? composerToolsPopover.hidden : false);
            });
        }

        if (toolsPopoverBackdrop) {
            toolsPopoverBackdrop.addEventListener("click", () => {
                setToolsPopoverOpen(false, { restoreFocus: true });
            });
        }

        window.addEventListener("resize", () => {
            if (composerToolsPopover && !composerToolsPopover.hidden) {
                positionToolsPopover();
            }
        });

        const workspaceEl = document.querySelector(".workspace");
        if (workspaceEl) {
            workspaceEl.addEventListener(
                "scroll",
                () => {
                    if (composerToolsPopover && !composerToolsPopover.hidden) {
                        positionToolsPopover();
                    }
                },
                { passive: true }
            );
        }

        if (clearModeChipBtn) {
            clearModeChipBtn.addEventListener("click", () => {
                setSelectedMode("Normal");
                if (messageInput) messageInput.focus();
            });
        }

        if (clearNotesChipBtn) {
            clearNotesChipBtn.addEventListener("click", () => {
                setSelectedNotesScope("");
                if (messageInput) messageInput.focus();
            });
        }

        // Notes Library & Ask My Notes (.txt / .md / typed .pdf + drag-and-drop)
        let pendingNoteFileMeta = { fileName: "", pageCount: 0 };

        function setNotesPdfProgress(msg) {
            if (!notesPdfProgress) return;
            notesPdfProgress.textContent = msg || "";
            notesPdfProgress.hidden = !msg;
        }

        async function loadFileIntoNotesForm(file) {
            if (!file) return;
            const lower = file.name.toLowerCase();
            const isPdf = lower.endsWith(".pdf") || file.type === "application/pdf";
            const isText = lower.endsWith(".txt") || lower.endsWith(".md");
            if (!isPdf && !isText) {
                showToast("Only .txt, .md, and .pdf files are supported.");
                if (noteFileInput) noteFileInput.value = "";
                return;
            }

            try {
                let extractedText = "";
                let pageCount = 0;

                if (isPdf) {
                    if (file.size >= 150 * 1024) {
                        setNotesPdfProgress(`Reading ${file.name}...`);
                    }
                    const res = await extractPdfText(file, {
                        onProgress: (page, total) => {
                            if (total >= 2 || file.size >= 150 * 1024) {
                                setNotesPdfProgress(`Reading page ${page} of ${total}...`);
                            }
                        },
                    });
                    extractedText = res.text;
                    pageCount = res.pageCount;
                } else {
                    if (file.size > MAX_PDF_BYTES) {
                        showToast("Note file exceeds 10 MB limit.");
                        if (noteFileInput) noteFileInput.value = "";
                        return;
                    }
                    extractedText = await readFileAsTextAsync(file);
                }

                if (extractedText.length > MAX_NOTE_CHARS) {
                    extractedText = extractedText.slice(0, MAX_NOTE_CHARS);
                    showToast("Text trimmed to fit storage");
                }

                pendingNoteFileMeta = { fileName: file.name, pageCount };
                if (noteContentInput) noteContentInput.value = extractedText;
                if (noteTitleInput && !noteTitleInput.value.trim()) {
                    noteTitleInput.value = file.name.replace(/\.(txt|md|pdf)$/i, "");
                }
            } catch (err) {
                pendingNoteFileMeta = { fileName: "", pageCount: 0 };
                showToast((err && err.message) || "Could not read the selected file.");
                if (noteFileInput) noteFileInput.value = "";
            } finally {
                setNotesPdfProgress("");
            }
        }

        if (noteLoadFileBtn && noteFileInput) {
            noteLoadFileBtn.addEventListener("click", () => noteFileInput.click());
            noteFileInput.addEventListener("change", () => {
                const file = noteFileInput.files && noteFileInput.files[0];
                if (file) loadFileIntoNotesForm(file);
            });
        }

        const dropTarget = toolPanes.notes || notesDropZone;
        if (dropTarget) {
            dropTarget.addEventListener("dragenter", (event) => {
                event.preventDefault();
                if (notesDropZone) notesDropZone.classList.add("is-dragover");
            });
            dropTarget.addEventListener("dragover", (event) => {
                event.preventDefault();
                if (notesDropZone) notesDropZone.classList.add("is-dragover");
            });
            dropTarget.addEventListener("dragleave", (event) => {
                if (event.currentTarget.contains(event.relatedTarget)) return;
                if (notesDropZone) notesDropZone.classList.remove("is-dragover");
            });
            dropTarget.addEventListener("drop", (event) => {
                event.preventDefault();
                if (notesDropZone) notesDropZone.classList.remove("is-dragover");
                const file =
                    event.dataTransfer &&
                    event.dataTransfer.files &&
                    event.dataTransfer.files[0];
                if (file) loadFileIntoNotesForm(file);
            });
        }

        if (addNoteForm) {
            addNoteForm.addEventListener("submit", (event) => {
                event.preventDefault();
                const subjectId = noteSubjectSelect ? noteSubjectSelect.value : "";
                const title = noteTitleInput ? noteTitleInput.value.trim() : "";
                const content = noteContentInput ? noteContentInput.value.trim() : "";
                const result = studentData.addNote({
                    subjectId,
                    title,
                    content,
                    fileName: pendingNoteFileMeta.fileName,
                    pageCount: pendingNoteFileMeta.pageCount,
                });
                if (result.error) {
                    showToast(result.error);
                    return;
                }
                pendingNoteFileMeta = { fileName: "", pageCount: 0 };
                if (noteTitleInput) noteTitleInput.value = "";
                if (noteContentInput) noteContentInput.value = "";
                if (noteFileInput) noteFileInput.value = "";
                showToast(result.trimmed ? "Text trimmed to fit storage" : "Note saved.");
            });
        }

        // Grounded notes Q&A is handled in the main chat via "Use notes" 

        // Quiz Generator
        if (quizGenerateForm) {
            quizGenerateForm.addEventListener("submit", (event) => {
                event.preventDefault();
                generateAndStartQuiz();
            });
        }

        if (quizNextBtn) {
            quizNextBtn.addEventListener("click", () => {
                if (!activeQuiz) return;
                activeQuizIndex += 1;
                if (activeQuizIndex < activeQuiz.questions.length) {
                    renderQuizQuestion();
                    return;
                }
                if (quizGenerateForm) quizGenerateForm.hidden = true;
                if (quizHistorySection) quizHistorySection.hidden = true;
                if (quizRunnerCard) quizRunnerCard.hidden = true;
                if (quizSummaryCard) quizSummaryCard.hidden = false;
                if (quizFinalScore) {
                    quizFinalScore.textContent = `${activeQuizScore} / ${activeQuiz.questions.length}`;
                }
                if (quizWeakTopics) {
                    quizWeakTopics.innerHTML = "";
                    if (!activeQuizWeakTopics.length) {
                        const ok = document.createElement("span");
                        ok.className = "tool-muted";
                        ok.textContent = "Great job — no weak topics flagged in this quiz!";
                        quizWeakTopics.appendChild(ok);
                    } else {
                        activeQuizWeakTopics.forEach((t) => {
                            const pill = document.createElement("span");
                            pill.className = "weak-topic-pill";
                            pill.textContent = t;
                            quizWeakTopics.appendChild(pill);
                        });
                    }
                }
                studentData.addQuizResult({
                    subjectId: activeQuiz.subjectId,
                    subjectName: activeQuiz.subjectName,
                    score: activeQuizScore,
                    total: activeQuiz.questions.length,
                    weakTopics: activeQuizWeakTopics,
                });
            });
        }

        if (quizResetViewBtn) {
            quizResetViewBtn.addEventListener("click", () => {
                activeQuiz = null;
                if (quizGenerateForm) quizGenerateForm.hidden = false;
                if (quizHistorySection) quizHistorySection.hidden = false;
                if (quizSummaryCard) quizSummaryCard.hidden = true;
                if (quizRunnerCard) quizRunnerCard.hidden = true;
            });
        }

        // Spaced-Repetition Flashcards
        if (fcGenerateForm) {
            fcGenerateForm.addEventListener("submit", async (event) => {
                event.preventDefault();
                const subjectId = fcSubjectSelect ? fcSubjectSelect.value : "";
                const notesItems = studentData.getSubjectNotesItems(subjectId);
                if (!notesItems.length) {
                    showToast("Add some notes for this subject first to generate flashcards.");
                    return;
                }
                const count = Math.max(3, Math.min(20, Number(fcCountInput ? fcCountInput.value : 8) || 8));
                if (fcGenerateBtn) {
                    fcGenerateBtn.disabled = true;
                    fcGenerateBtn.textContent = "Generating...";
                }
                try {
                    const res = await fetch("/flashcards", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ notes: notesItems, count }),
                    });
                    const data = await res.json();
                    if (!res.ok) {
                        throw new Error(friendlyHttpErrorMessage(res.status, data.error));
                    }
                    const created = studentData.addFlashcards(subjectId, data.cards || []);
                    fcFlipped = false;
                    fcTotalInRound = studentData.getDueFlashcards().length;
                    showToast(`Added ${created.length} flashcards for review.`);
                } catch (err) {
                    showToast(err.message || "Could not generate flashcards.");
                } finally {
                    if (fcGenerateBtn) {
                        fcGenerateBtn.disabled = false;
                        fcGenerateBtn.textContent = "Generate";
                    }
                }
            });
        }

        if (fcFlipCardBtn) {
            fcFlipCardBtn.addEventListener("click", () => {
                fcFlipped = !fcFlipped;
                fcHasFlippedOnce = true;
                renderFlashcardsTab();
            });
        }

        if (fcGotItBtn) {
            fcGotItBtn.addEventListener("click", () => {
                const due = studentData.getDueFlashcards();
                if (!due.length) return;
                fcFlipped = false;
                studentData.reviewFlashcard(due[0].id, true);
            });
        }

        if (fcAgainBtn) {
            fcAgainBtn.addEventListener("click", () => {
                const due = studentData.getDueFlashcards();
                if (!due.length) return;
                fcFlipped = false;
                studentData.reviewFlashcard(due[0].id, false);
            });
        }

        // Planner button
        if (planWeekBtn) {
            planWeekBtn.addEventListener("click", runStudyPlanner);
        }

        // Attendance form
        if (addSubjectForm) {
            addSubjectForm.addEventListener("submit", (event) => {
                event.preventDefault();
                const name = attSubjNameInput ? attSubjNameInput.value.trim() : "";
                if (!name) return;
                studentData.addSubject({
                    name,
                    credits: attSubjCreditsInput ? attSubjCreditsInput.value : 3,
                    targetPct: attSubjTargetInput ? attSubjTargetInput.value : 75,
                });
                if (attSubjNameInput) attSubjNameInput.value = "";
            });
        }

        // CGPA forms
        if (addSemesterForm) {
            addSemesterForm.addEventListener("submit", (event) => {
                event.preventDefault();
                const label = semLabelInput ? semLabelInput.value.trim() : "";
                const sgpa = semSgpaInput ? semSgpaInput.value : "";
                const credits = semCreditsInput ? semCreditsInput.value : 20;
                if (!label || sgpa === "") return;
                studentData.addSemester({ label, sgpa, credits });
                if (semLabelInput) semLabelInput.value = "";
                if (semSgpaInput) semSgpaInput.value = "";
            });
        }

        if (targetCgpaInput) {
            targetCgpaInput.addEventListener("input", () => {
                studentData.setTargetGoal(targetCgpaInput.value, undefined);
            });
        }
        if (nextSemCreditsInput) {
            nextSemCreditsInput.addEventListener("input", () => {
                studentData.setTargetGoal(undefined, nextSemCreditsInput.value);
            });
        }

        // Exams & Tasks forms
        if (addExamForm) {
            addExamForm.addEventListener("submit", (event) => {
                event.preventDefault();
                const title = examTitleInput ? examTitleInput.value.trim() : "";
                const date = examDateInput ? examDateInput.value : "";
                const subjectId = examSubjectSelect ? examSubjectSelect.value : "";
                if (!title || !date) return;
                studentData.addExam({ title, subjectId, date });
                if (examTitleInput) examTitleInput.value = "";
            });
        }

        if (addTaskForm) {
            addTaskForm.addEventListener("submit", (event) => {
                event.preventDefault();
                const title = taskTitleInput ? taskTitleInput.value.trim() : "";
                const dueDate = taskDueInput ? taskDueInput.value : "";
                const subjectId = taskSubjectSelect ? taskSubjectSelect.value : "";
                if (!title) return;
                studentData.addTask({ title, subjectId, dueDate });
                if (taskTitleInput) taskTitleInput.value = "";
            });
        }

        // Focus Timer
        let focusPreset = "25-5";
        let focusPhase = "focus";
        let focusMins = 25;
        let breakMins = 5;
        let pomoDurationSec = 25 * 60;
        let pomoRemainingSec = pomoDurationSec;
        let pomoInterval = null;
        let savedTimer = null;

        function playSoftBeep() {
            try {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                const ctx = new AudioCtx();
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = "sine";
                osc.frequency.setValueAtTime(528, ctx.currentTime);
                gain.gain.setValueAtTime(0.001, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.05);
                gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.75);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start();
                osc.stop(ctx.currentTime + 0.8);
            } catch (err) {
                /* Ignore audio context restrictions */
            }
        }

        function syncPresetDurations() {
            if (focusPreset === "25-5") {
                focusMins = 25;
                breakMins = 5;
            } else if (focusPreset === "50-10") {
                focusMins = 50;
                breakMins = 10;
            } else {
                focusMins = Math.max(1, Number(pomoCustomFocusInput ? pomoCustomFocusInput.value : 30) || 30);
                breakMins = Math.max(1, Number(pomoCustomBreakInput ? pomoCustomBreakInput.value : 5) || 5);
            }
            const activeMins = focusPhase === "focus" ? focusMins : breakMins;
            pomoDurationSec = activeMins * 60;
            pomoRemainingSec = pomoDurationSec;
        }

        function renderPomodoro() {
            const mins = Math.floor(pomoRemainingSec / 60);
            const secs = pomoRemainingSec % 60;
            if (pomoTimeDisplay) {
                pomoTimeDisplay.textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
            }
            if (pomoRingCircle) {
                const progress = pomoDurationSec > 0 ? pomoRemainingSec / pomoDurationSec : 0;
                pomoRingCircle.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - progress));
            }
            if (pomoModeLabel) {
                pomoModeLabel.textContent = focusPhase === "focus" ? "Focus" : "Break";
            }
            if (pomoStartPauseBtn) {
                pomoStartPauseBtn.textContent = pomoInterval ? "Pause" : "Start";
            }
        }

        function stopPomodoro() {
            if (pomoInterval) {
                clearInterval(pomoInterval);
                pomoInterval = null;
            }
            renderPomodoro();
        }

        pomoPresetBtns.forEach((btn) => {
            btn.addEventListener("click", () => {
                stopPomodoro();
                focusPreset = btn.getAttribute("data-pomo-preset") || "25-5";
                pomoPresetBtns.forEach((other) => other.classList.toggle("is-active", other === btn));
                if (pomoCustomFields) pomoCustomFields.hidden = focusPreset !== "custom";
                syncPresetDurations();
                renderPomodoro();
            });
        });

        [pomoCustomFocusInput, pomoCustomBreakInput].forEach((input) => {
            if (!input) return;
            input.addEventListener("input", () => {
                if (focusPreset === "custom" && !pomoInterval) {
                    syncPresetDurations();
                    renderPomodoro();
                }
            });
        });

        pomoPhaseBtns.forEach((btn) => {
            btn.addEventListener("click", () => {
                stopPomodoro();
                focusPhase = btn.getAttribute("data-pomo-phase") || "focus";
                pomoPhaseBtns.forEach((other) => other.classList.toggle("is-active", other === btn));
                syncPresetDurations();
                renderPomodoro();
            });
        });

        if (pomoStartPauseBtn) {
            pomoStartPauseBtn.addEventListener("click", () => {
                if (pomoInterval) {
                    stopPomodoro();
                    return;
                }
                if (pomoRemainingSec <= 0) {
                    syncPresetDurations();
                }
                if (focusSavedStatus) focusSavedStatus.hidden = true;

                pomoInterval = setInterval(() => {
                    pomoRemainingSec -= 1;
                    if (pomoRemainingSec <= 0) {
                        pomoRemainingSec = 0;
                        stopPomodoro();
                        playSoftBeep();

                        if (focusPhase === "focus") {
                            const selectedTaskId = focusTaskSelect ? focusTaskSelect.value : "";
                            const selectedTaskObj = studentData
                                .getState()
                                .tasks.find((t) => t.id === selectedTaskId);

                            studentData.addFocusSession({
                                date: toLocalDateKey(new Date()),
                                minutes: focusMins,
                                task: selectedTaskObj ? selectedTaskObj.title : "",
                                subjectId: focusSubjectSelect ? focusSubjectSelect.value : "",
                            });
                            if (focusSavedStatus) {
                                focusSavedStatus.hidden = false;
                                clearTimeout(savedTimer);
                                savedTimer = setTimeout(() => {
                                    focusSavedStatus.hidden = true;
                                }, 4000);
                            }
                            if (selectedTaskObj && !selectedTaskObj.done && focusCompleteTaskPrompt) {
                                pendingCompletedTaskId = selectedTaskObj.id;
                                if (focusCompleteTaskText) {
                                    focusCompleteTaskText.textContent = `Mark "${selectedTaskObj.title}" as done?`;
                                }
                                focusCompleteTaskPrompt.hidden = false;
                            }
                            showToast("Session saved");
                        } else {
                            showToast("Break finished! Ready to focus.");
                        }
                        return;
                    }
                    renderPomodoro();
                }, 1000);
                renderPomodoro();
            });
        }

        if (pomoResetBtn) {
            pomoResetBtn.addEventListener("click", () => {
                stopPomodoro();
                syncPresetDurations();
                renderPomodoro();
            });
        }

        // Profile form, Follow-up Toggle & Reset All Data
        if (focusMarkDoneBtn) {
            focusMarkDoneBtn.addEventListener("click", () => {
                if (pendingCompletedTaskId) {
                    studentData.updateTask(pendingCompletedTaskId, { done: true });
                    pendingCompletedTaskId = "";
                    showToast("Task marked done!");
                }
                if (focusCompleteTaskPrompt) focusCompleteTaskPrompt.hidden = true;
            });
        }

        if (focusSkipDoneBtn) {
            focusSkipDoneBtn.addEventListener("click", () => {
                pendingCompletedTaskId = "";
                if (focusCompleteTaskPrompt) focusCompleteTaskPrompt.hidden = true;
            });
        }

        if (suggestToggleCheckbox) {
            suggestToggleCheckbox.addEventListener("change", () => {
                studentData.setSuggestEnabled(suggestToggleCheckbox.checked);
                showToast(
                    suggestToggleCheckbox.checked
                        ? "Follow-up suggestions enabled."
                        : "Follow-up suggestions disabled."
                );
            });
        }

        if (profileForm) {
            profileForm.addEventListener("submit", (event) => {
                event.preventDefault();
                studentData.setProfile({
                    name: profileNameInput ? profileNameInput.value : "",
                    course: profileCourseInput ? profileCourseInput.value : "",
                    semester: profileSemesterInput ? profileSemesterInput.value : "",
                });
                showToast("Profile updated.");
            });
        }

        if (resetAllDataBtn) {
            resetAllDataBtn.addEventListener("click", () => {
                openConfirmDialog({
                    title: "Reset all student data?",
                    description:
                        "This will erase your profile, subjects, attendance, CGPA semesters, exams, tasks, and focus logs.",
                    okLabel: "Reset all data",
                    onConfirm: () => {
                        studentData.resetAll();
                        showToast("All student data has been reset.");
                    },
                });
            });
        }

        studentData.subscribe(renderDashboard);
        syncPresetDurations();
        renderPomodoro();
        renderDashboard();
    }

    /* ----------------------------------------------------------------------
       Composer, Mode Selector & Sidebar Actions
       ---------------------------------------------------------------------- */
    function updateComposerState() {
        if (!messageInput) return;
        messageInput.style.height = "auto";
        messageInput.style.height = `${Math.min(messageInput.scrollHeight, 168)}px`;

        if (sendBtn) {
            sendBtn.disabled = isGenerating || messageInput.value.trim().length === 0;
        }
    }

    function setPromptInComposer(text) {
        if (!messageInput) return;
        messageInput.value = text;
        updateComposerState();
        messageInput.focus();
        const end = messageInput.value.length;
        messageInput.setSelectionRange(end, end);
    }

    function initComposerAndModes() {
        if (modeSelector) {
            const modeButtons = modeSelector.querySelectorAll(".mode-option");
            modeButtons.forEach((btn) => {
                btn.addEventListener("click", () => {
                    setSelectedMode(btn.getAttribute("data-mode") || "Normal");
                    setToolsPopoverOpen(false, { restoreFocus: true });
                });
            });
        }

        if (!messageInput || !chatForm) return;

        messageInput.addEventListener("input", updateComposerState);

        messageInput.addEventListener("keydown", (event) => {
            if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                if (!sendBtn.disabled) {
                    chatForm.requestSubmit();
                }
            }
        });

        chatForm.addEventListener("submit", (event) => {
            event.preventDefault();
            if (isGenerating) return;
            const text = messageInput.value.trim();
            if (!text) return;
            messageInput.value = "";
            updateComposerState();
            sendMessage(text);
        });

        if (stopGenBtn) {
            stopGenBtn.addEventListener("click", stopGenerating);
        }

        if (toastRetryBtn) {
            toastRetryBtn.addEventListener("click", () => {
                const retry = lastFailedPayload;
                hideToast();
                if (retry && retry.message) {
                    sendMessage(retry.message, {
                        skipUserAppend: true,
                        replaceLast: Boolean(retry.replace_last),
                        attachmentOverride: retry.attachment || null,
                    });
                }
            });
        }

        updateComposerState();
    }

    function initSidebarAndTopbarActions() {
        navItems.forEach((item) => {
            item.addEventListener("click", () => {
                const target = item.getAttribute("data-nav");
                setSidebarOpen(false);
                if (target === "My Dashboard") {
                    if (LIBRARY_TABS.has(getCurrentDashboardTabKey())) {
                        switchDashboardTab("overview");
                    }
                    setDashboardOpen(true);
                    return;
                }
                if (target === "Library") {
                    setDashboardOpen(true);
                    switchDashboardTab("notes");
                    return;
                }
                setDashboardOpen(false);
                setActiveNav("Assistant");
            });
        });

        if (chatSearchInput) {
            chatSearchInput.addEventListener("input", filterHistoryList);
        }

        if (newChatBtn) {
            newChatBtn.addEventListener("click", startNewChat);
        }

        if (clearHistoryBtn) {
            clearHistoryBtn.addEventListener("click", () => {
                setSidebarOpen(false);
                openConfirmDialog({
                    title: "Clear all chat history?",
                    description:
                        "This will remove all saved chats from this browser and reset your active session.",
                    okLabel: "Clear all",
                    onConfirm: clearAllHistory,
                });
            });
        }

        if (exportMenuBtn && exportMenu) {
            exportMenuBtn.addEventListener("click", () => {
                setExportMenuOpen(exportMenu.hidden);
            });

            exportMenu.querySelectorAll("[data-export]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const fmt = btn.getAttribute("data-export") || "md";
                    setExportMenuOpen(false);
                    exportCurrentChat(fmt);
                });
            });
        }

        suggestionCards.forEach((card) => {
            card.addEventListener("click", () => {
                const prompt = card.getAttribute("data-prompt");
                if (prompt) sendMessage(prompt);
            });
        });

        quickActionChips.forEach((chip) => {
            chip.addEventListener("click", () => {
                const action = chip.getAttribute("data-action");
                const state = studentData.getState();
                const hasSetupData = studentData.hasData();
                if (action === "skip-class") {
                    if (!hasSetupData || !state.subjects.length) {
                        if (!hasSetupData && !state.onboardingCompleted && onboardingOverlay) {
                            onboardingOverlay.hidden = false;
                            if (onbNameInput) onbNameInput.focus();
                        } else {
                            setDashboardOpen(true);
                            switchDashboardTab("attendance");
                            showToast("Add your subjects first to check attendance.");
                        }
                        return;
                    }
                    sendMessage(
                        "Can I skip a class today? Check my subject-wise attendance and tell me exact numbers."
                    );
                    return;
                }
                if (action === "plan-week") {
                    if (!hasSetupData && !state.onboardingCompleted && onboardingOverlay) {
                        onboardingOverlay.hidden = false;
                        if (onbNameInput) onbNameInput.focus();
                        return;
                    }
                    runStudyPlanner();
                    return;
                }
                if (action === "start-quiz") {
                    const subjId = chip.getAttribute("data-subject-id") || "";
                    setDashboardOpen(true);
                    switchDashboardTab("quiz");
                    if (quizSubjectSelect && subjId) {
                        quizSubjectSelect.value = subjId;
                    }
                    if (studentData.getSubjectNotesText(subjId)) {
                        generateAndStartQuiz(subjId);
                    } else {
                        showToast("Select or add notes for a subject to generate a quiz.");
                    }
                    return;
                }
                const prompt = chip.getAttribute("data-prompt");
                if (prompt) sendMessage(prompt);
            });
        });
    }

    async function fetchHealthModel() {
        try {
            const res = await fetch("/health");
            if (!res.ok) return;
            const data = await res.json();
            if (data && data.model) {
                if (modelPillText) modelPillText.textContent = data.model;
                if (aboutModelName) aboutModelName.textContent = data.model;
            }
        } catch (err) {
            /* Keep default pill text if health check fails */
        }
    }

    /* ----------------------------------------------------------------------
       Bootstrap
       ---------------------------------------------------------------------- */
    studentData.load();
    configureMarkdown();
    loadStorageState();
    initTheme();
    initDesktopSidebarRail();
    initNavigationAndShortcuts();
    initOnboarding();
    initScrollTracking();
    initVoiceControls();
    initFileAttachment();
    initDashboard();
    initComposerAndModes();
    initSidebarAndTopbarActions();
    renderHistoryList();
    renderActiveConversation();
    fetchHealthModel();

    if (typeof window !== "undefined") {
        window.__studentData = studentData;
    }
})();
