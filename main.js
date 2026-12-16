import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
const isSafeHref = (raw, allowHash = false) => {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (allowHash && /^#[a-zA-Z0-9_-]+$/.test(trimmed)) return true;
  try {
    return new URL(trimmed).protocol === 'https:';
  } catch {
    return false;
  }
};

/* 1. Word-split statement reveal for Onda ink animation */
(() => {
  const lead = document.getElementById('statement-lead');
  if (!lead) return;
  const words = lead.textContent.trim().split(/\s+/);
  lead.style.setProperty('--n', String(words.length));
  lead.textContent = '';
  words.forEach((word, i) => {
    const span = document.createElement('span');
    span.className = 'w';
    span.style.setProperty('--i', String(i));
    span.textContent = word;
    lead.append(span);
    if (i < words.length - 1) lead.append(' ');
  });
})();

/* 2. Compute Onda scroll geometry custom properties dynamically */
function measureScenes() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const againSection = document.getElementById('again');
  if (againSection) {
    const isCompact = vw < 900;
    const radius = isCompact ? Math.max(540, vw * 1.45) : Math.max(1040, vw * 0.92);
    const cardW = isCompact
      ? clamp(Math.floor(Math.min(268, vw * 0.66)), 210, 268)
      : clamp(Math.floor(Math.min(350, vw * 0.25)), 260, 350);
    const step = isCompact
      ? clamp(((cardW + 86) / radius) * (180 / Math.PI), 28, 38)
      : clamp(((cardW + 72) / radius) * (180 / Math.PI), 16, 24);
    againSection.style.setProperty('--card', cardW.toFixed(1) + 'px');
    againSection.style.setProperty('--radius', radius.toFixed(1) + 'px');
    againSection.style.setProperty('--step', step.toFixed(3) + 'deg');
    againSection.style.setProperty('--again-wheel-top', isCompact ? '14px' : '20px');
    againSection.style.setProperty('--again-swing-r', isCompact ? '4.5deg' : '5deg');
    const cardHeights = [...againSection.querySelectorAll('.partner__card')].map(el => el.offsetHeight || 0);
    const maxCardH = Math.max(isCompact ? 240 : 340, ...cardHeights);
    againSection.style.setProperty('--again-stage-h', Math.round(maxCardH + (isCompact ? 62 : 84)) + 'px');
    againSection.dataset.stepDeg = step.toFixed(3);
  }

  const footer = document.getElementById('footer');
  const footerPeriod = document.querySelector('#footer .footer__period');
  const footerAperture = document.querySelector('#footer .footer__aperture');
  if (footer && footerPeriod && footerAperture) {
    const ratio = clamp(footerPeriod.offsetWidth / Math.max(1, footerAperture.offsetWidth), 0.08, 1);
    footer.style.setProperty('--footer-dot', ratio.toFixed(4));
  }
}

addEventListener('resize', measureScenes, { passive: true });
document.fonts?.ready.then(measureScenes);
requestAnimationFrame(measureScenes);

/* 4. IntersectionObserver triggers (.is-in / .is-offscreen) */
const motionTargets = document.querySelectorAll('#hero, #footer, [data-8b-motion], #work .work__head');
if ('IntersectionObserver' in window) {
  const visObs = new IntersectionObserver(
    entries => {
      for (const entry of entries) {
        const el = entry.target;
        if (el.id === 'hero' || el.id === 'footer') {
          el.classList.toggle('is-offscreen', !entry.isIntersecting);
        } else if (entry.isIntersecting) {
          if (el.classList.contains('work__head')) {
            document.getElementById('work-title')?.classList.add('is-in');
          } else {
            el.classList.add('is-in');
          }
        }
      }
    },
    { rootMargin: '80px 0px', threshold: 0.01 }
  );
  motionTargets.forEach(el => visObs.observe(el));
  addEventListener('pagehide', () => visObs.disconnect());
} else {
  document.querySelectorAll('[data-8b-motion]').forEach(el => el.classList.add('is-in'));
  document.getElementById('work-title')?.classList.add('is-in');
}

/* 5. Interactive Non-Blocking Experience Curved Wheel Controller */
(() => {
  const section = document.getElementById('again');
  const swing = document.getElementById('again-swing');
  const wheel = document.getElementById('again-wheel');
  if (!section || !swing || !wheel) return;

  const partners = [...wheel.querySelectorAll('.partner')];
  if (!partners.length) return;
  const prevBtn = document.getElementById('again-prev');
  const nextBtn = document.getElementById('again-next');
  const countEl = document.getElementById('again-sync-count');
  const chips = [...section.querySelectorAll('.again__chip[data-project]')];

  let activeIdx = 0;
  let targetPos = 0;
  let curPos = 0;
  let vel = 0;
  let rafId = 0;
  let lastTs = 0;
  let manualMode = false;
  let ptrDown = false;
  let isDragging = false;
  let ptrId = -1;
  let startX = 0;
  let startY = 0;
  let dragStartPos = 0;
  let suppressClickUntil = 0;

  function getStepDeg() {
    return parseFloat(section.dataset.stepDeg) || (window.innerWidth < 900 ? 32 : 20);
  }

  function readVisualPos() {
    const tf = getComputedStyle(wheel).transform;
    if (!tf || tf === 'none') return curPos;
    const m = tf.match(/^matrix\(([^,]+),([^,]+)/);
    if (!m) return curPos;
    const deg = Math.atan2(parseFloat(m[2]), parseFloat(m[1])) * (180 / Math.PI);
    return clamp(-deg / Math.max(1, getStepDeg()), -0.25, partners.length - 0.75);
  }

  function ensureManual(syncFromVisual = true) {
    if (manualMode) return;
    if (syncFromVisual) {
      curPos = readVisualPos();
      targetPos = clamp(Math.round(curPos), 0, partners.length - 1);
      applyWheelAngle();
    }
    manualMode = true;
    section.classList.add('is-manual');
  }

  function syncWheelUI(idx) {
    activeIdx = clamp(Math.round(idx), 0, partners.length - 1);
    partners.forEach((p, i) => p.classList.toggle('is-active', i === activeIdx));
    if (countEl) countEl.textContent = `${String(activeIdx + 1).padStart(2, '0')} / ${String(partners.length).padStart(2, '0')}`;
    if (prevBtn) prevBtn.disabled = activeIdx === 0;
    if (nextBtn) nextBtn.disabled = activeIdx === partners.length - 1;
  }

  function applyWheelAngle() {
    const rot = -curPos * getStepDeg();
    wheel.style.setProperty('--wheel-rot', rot.toFixed(3) + 'deg');
  }

  function tickWheel(now) {
    const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
    lastTs = now;
    if (motionQuery.matches) {
      curPos = targetPos;
      vel = 0;
      applyWheelAngle();
      rafId = 0;
      return;
    }
    if (!isDragging) {
      const force = (targetPos - curPos) * 195 - vel * 24;
      vel += (force / 0.85) * dt;
      curPos += vel * dt;
    }
    applyWheelAngle();
    const settled = !isDragging && Math.abs(targetPos - curPos) < 0.002 && Math.abs(vel) < 0.006;
    if (!settled) {
      rafId = requestAnimationFrame(tickWheel);
    } else {
      curPos = targetPos;
      vel = 0;
      applyWheelAngle();
      rafId = 0;
    }
  }

  function ensureWheelLoop() {
    if (motionQuery.matches) {
      curPos = targetPos;
      applyWheelAngle();
    } else if (!rafId) {
      lastTs = 0;
      rafId = requestAnimationFrame(tickWheel);
    }
  }

  function snapTo(idx) {
    ensureManual(true);
    targetPos = clamp(Math.round(idx), 0, partners.length - 1);
    syncWheelUI(targetPos);
    ensureWheelLoop();
  }

  prevBtn?.addEventListener('click', () => {
    const base = manualMode ? targetPos : Math.round(readVisualPos());
    snapTo(base - 1);
  });
  nextBtn?.addEventListener('click', () => {
    const base = manualMode ? targetPos : Math.round(readVisualPos());
    snapTo(base + 1);
  });

  partners.forEach((p, idx) => {
    const card = p.querySelector('.partner__card');
    card?.addEventListener('click', e => {
      if (performance.now() < suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (idx !== activeIdx && !e.target.closest('[data-project]')) {
        e.stopImmediatePropagation();
        snapTo(idx);
      }
    }, true);
  });

  chips.forEach(chip => {
    chip.addEventListener('click', () => {
      const idx = partners.findIndex(p => p.querySelector(`[data-project="${chip.dataset.project}"]`));
      if (idx >= 0) snapTo(idx);
    });
  });

  swing.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('button, a')) return;
    ptrDown = true;
    isDragging = false;
    ptrId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    dragStartPos = manualMode ? curPos : readVisualPos();
    vel = 0;
  });

  swing.addEventListener('pointermove', e => {
    if (!ptrDown || e.pointerId !== ptrId) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (!isDragging) {
      if (Math.abs(dx) > 7 && Math.abs(dx) > Math.abs(dy)) {
        isDragging = true;
        ensureManual(false);
        swing.classList.add('is-dragging');
        try { swing.setPointerCapture(ptrId); } catch {}
      } else if (Math.abs(dy) > 12) {
        ptrDown = false;
        return;
      } else {
        return;
      }
    }
    const dragScale = clamp((swing.clientWidth || 360) * 0.42, 140, 290);
    curPos = clamp(dragStartPos - dx / dragScale, -0.25, partners.length - 0.75);
    applyWheelAngle();
  });

  const endWheelDrag = e => {
    if (!ptrDown || (e && e.pointerId !== ptrId)) return;
    ptrDown = false;
    if (isDragging) {
      isDragging = false;
      swing.classList.remove('is-dragging');
      suppressClickUntil = performance.now() + 260;
      try { swing.releasePointerCapture(ptrId); } catch {}
      snapTo(Math.round(curPos));
    }
  };
  swing.addEventListener('pointerup', endWheelDrag);
  swing.addEventListener('pointercancel', endWheelDrag);

  let wheelLock = 0;
  swing.addEventListener('wheel', e => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 12) return;
    e.preventDefault();
    const now = performance.now();
    if (now < wheelLock) return;
    wheelLock = now + 260;
    const base = manualMode ? targetPos : Math.round(readVisualPos());
    snapTo(base + (e.deltaX > 0 ? 1 : -1));
  }, { passive: false });

  addEventListener('resize', applyWheelAngle, { passive: true });
  syncWheelUI(0);
  applyWheelAngle();
})();

/* 6. Project Detail Dialog Modal (Structured component schema, Public projects only) */
const projectDetails = Object.assign(Object.create(null), {
  campus: {
    category: 'Flask · Gemini AI · PostgreSQL · Render Live (May 2026)',
    title: 'Smart College Complaint Management System',
    tags: ['Python & Flask', 'Gemini AI', 'PostgreSQL', 'Deployed on Render'],
    preview: { src: './assets/projects/smart-cms-dashboard.webp', alt: 'QQGPT Smart College Complaint System student dashboard preview' },
    specs: [
      { label: 'Role', value: 'Full-stack & AI drafting flow' },
      { label: 'Workflow', value: 'Submit -> Classify -> Admin Queue' },
      { label: 'Deployment', value: 'GitHub repo + Live on Render' }
    ],
    paragraphs: [
      'Built for Quli Qutub Shah Government Polytechnic so students have one clear place to file, track, and follow up on campus issues — including anonymous tracking codes.',
      'Includes QQGPT Live Assistant powered by Google Gemini AI during submission and a dedicated administrative triage dashboard deployed on Render with PostgreSQL.'
    ],
    linkLabel: 'View repo on GitHub',
    linkHref: 'https://github.com/syedmuzammilansar/Smart-college-complaint-management-system',
    liveLabel: 'Open Live Demo',
    liveHref: 'https://smart-college-complaint-management-system.onrender.com'
  },
  iris: {
    category: 'FastAPI · scikit-learn · Pydantic · Uvicorn',
    title: 'Iris Classifier FastAPI',
    tags: ['Python', 'FastAPI', 'LogisticRegression', 'REST API'],
    specs: [
      { label: 'Model', value: 'scikit-learn LogisticRegression (80/20 split)' },
      { label: 'Endpoint', value: 'POST /predict with Pydantic validation' },
      { label: 'Interface', value: 'Embedded HTML client + Uvicorn Procfile' }
    ],
    paragraphs: [
      'Trains a LogisticRegression classifier on the scikit-learn Iris dataset (random_state=42) and serves real-time flower species predictions over FastAPI.',
      'Includes strict Pydantic schema validation across four numeric measurements (sepal and petal length/width) and an interactive HTML prediction frontend.'
    ],
    linkLabel: 'View repo on GitHub',
    linkHref: 'https://github.com/syedmuzammilansar/iris-fastapi'
  },
  placement: {
    category: 'Java 17 · SQLite JDBC · Multithreading · Maven',
    title: 'Campus Placement System',
    tags: ['Java 17 OOP', 'SQLite JDBC', 'Streams API', 'Multithreading'],
    specs: [
      { label: 'Screening', value: 'Lambda @FunctionalInterface eligibility checks' },
      { label: 'Ranking', value: 'Comparable & Comparator merit sorting' },
      { label: 'Concurrency', value: 'Synchronized multi-thread alerts + CSV log' }
    ],
    paragraphs: [
      'Modular Java recruitment engine built to help college Training & Placement Officers filter student cohorts across branch, CGPA cutoff, and backlog limits.',
      'Pairs custom domain exceptions (CutoffNotMetException, BacklogExceededException) with Java Streams grouping, SQLite JDBC persistence, and concurrent notification dispatch.'
    ],
    linkLabel: 'View repo on GitHub',
    linkHref: 'https://github.com/syedmuzammilansar/campus-placement-system'
  },
  'exp-flyrank': {
    category: 'Jul 2026 to present · Machine Learning Intern',
    title: 'FlyRank AI',
    tags: ['Agentic Systems', 'LLM Workflows', 'Context Design', 'Grounded Evals'],
    specs: [
      { label: 'Role', value: 'Machine Learning Intern' },
      { label: 'Tenure', value: 'Jul 2026 to present' },
      { label: 'Focus', value: 'Grounded agent workflows & evals' }
    ],
    paragraphs: [
      'Working as a Machine Learning Intern focused on practical agentic workflows, structured LLM orchestration, and grounded evaluation tooling.',
      'Emphasis on reliable prompt constraints, tool-calling loops, and verifiable outputs rather than brittle single-shot prompting.'
    ],
    linkLabel: 'View LinkedIn profile',
    linkHref: 'https://www.linkedin.com/in/syed-muzammil-ansar-0095022a7/'
  },
  'exp-future': {
    category: 'Oct 2026 to present · Prompt Engineering Intern',
    title: 'Future Interns',
    tags: ['Prompt Engineering', 'Structured JSON', 'Instruction Design', 'Review Workflows'],
    specs: [
      { label: 'Role', value: 'Prompt Engineering Intern' },
      { label: 'Tenure', value: 'Oct 2026 to present' },
      { label: 'Focus', value: 'Reliable model instructions' }
    ],
    paragraphs: [
      'Designing clear, repeatable model instructions and multi-turn prompt templates with explicit formatting guardrails.',
      'Focused on predictable JSON schemas and reduced ambiguity across user-facing drafting flows.'
    ],
    linkLabel: 'View LinkedIn profile',
    linkHref: 'https://www.linkedin.com/in/syed-muzammil-ansar-0095022a7/'
  },
  'exp-gdg': {
    category: 'Sep 2026 to present · MJCET Developer Community',
    title: 'GDG On Campus (MJCET)',
    tags: ['Web Engineering', 'Applied AI', 'MJCET', 'Peer Workshops'],
    specs: [
      { label: 'Affiliation', value: 'Member · MJCET Chapter' },
      { label: 'Tenure', value: 'Sep 2026 to present' },
      { label: 'Tracks', value: 'Web & Applied AI Sessions' }
    ],
    paragraphs: [
      'Active member of Google Developer Groups On Campus at Muffakham Jah College of Engineering & Technology in Hyderabad.',
      'Participating in technical peer tracks covering modern frontend workflows, full-stack fundamentals, and practical AI tooling.'
    ],
    linkLabel: 'View LinkedIn profile',
    linkHref: 'https://www.linkedin.com/in/syed-muzammil-ansar-0095022a7/'
  },
  'exp-innomatics': {
    category: 'Earlier in 2026 · Agentic AI Intern',
    title: 'Innomatics Research Labs',
    tags: ['Agentic Pipelines', 'Tool Calling', 'Python Prototypes', 'Task Routing'],
    specs: [
      { label: 'Role', value: 'Agentic AI Intern' },
      { label: 'Timeline', value: 'Earlier in 2026' },
      { label: 'Deliverable', value: 'Tool-use prototypes & pipelines' }
    ],
    paragraphs: [
      'Designed multi-step agentic AI prototypes pairing structured system prompts with explicit tool execution steps.',
      'Practiced debugging intermediate failure modes and tightening step verification between model responses.'
    ],
    linkLabel: 'View LinkedIn profile',
    linkHref: 'https://www.linkedin.com/in/syed-muzammil-ansar-0095022a7/'
  },
  'exp-forage-skyscanner': {
    category: 'JOB SIMULATIONS · Skyscanner via Forage · Dec 2025',
    title: 'Front-End Software Engineering',
    tags: ['HTML5 & CSS3', 'JavaScript', 'Backpack Design System', 'Responsive UI'],
    specs: [
      { label: 'Program', value: 'Skyscanner via Forage' },
      { label: 'Date', value: 'Dec 2025' },
      { label: 'Focus', value: 'Backpack UI components & responsive web' }
    ],
    paragraphs: [
      'Front-End Software Engineering | Skyscanner via Forage | Dec 2025',
      'Practiced responsive web development with HTML, CSS and JavaScript, using reusable UI components from Skyscanner\'s Backpack design system.'
    ],
    linkLabel: 'View LinkedIn profile',
    linkHref: 'https://www.linkedin.com/in/syed-muzammil-ansar-0095022a7/'
  },
  'exp-forage-aws': {
    category: 'JOB SIMULATIONS · AWS APAC via Forage · Dec 2025',
    title: 'Solutions Architecture',
    tags: ['AWS Architecture', 'Reliability', 'Cost Optimization', 'Cloud Design'],
    specs: [
      { label: 'Program', value: 'AWS APAC via Forage' },
      { label: 'Date', value: 'Dec 2025' },
      { label: 'Focus', value: 'Reliability & cloud cost trade-offs' }
    ],
    paragraphs: [
      'Solutions Architecture | AWS APAC via Forage | Dec 2025',
      'Prepared a cloud architecture recommendation covering reliability and cost.'
    ],
    linkLabel: 'View LinkedIn profile',
    linkHref: 'https://www.linkedin.com/in/syed-muzammil-ansar-0095022a7/'
  },
  'exp-forage-ea': {
    category: 'JOB SIMULATIONS · Electronic Arts via Forage · Dec 2025',
    title: 'Software Engineering',
    tags: ['Object-Oriented Design', 'Debugging', 'Game Systems', 'C++ / OOP'],
    specs: [
      { label: 'Program', value: 'Electronic Arts via Forage' },
      { label: 'Date', value: 'Dec 2025' },
      { label: 'Focus', value: 'OOP game functionality & debugging' }
    ],
    paragraphs: [
      'Software Engineering | Electronic Arts via Forage | Dec 2025',
      'Practiced implementing object-oriented game functionality and debugging.'
    ],
    linkLabel: 'View LinkedIn profile',
    linkHref: 'https://www.linkedin.com/in/syed-muzammil-ansar-0095022a7/'
  },
  'cap-agentic': {
    category: 'CAPABILITIES · APPLIED INTELLIGENCE',
    title: 'Agentic AI & LLMs',
    tags: ['Prompt Engineering', 'Gemini API', 'Claude', 'Ollama'],
    preview: { src: './assets/projects/smart-cms-submit.webp', alt: 'AI-assisted issue drafting inside QQGPT Smart CMS' },
    specs: [
      { label: 'Core Loop', value: 'Prompt -> Tool Call -> Human Review' },
      { label: 'Applied Build', value: 'Smart College CMS Live Assistant' },
      { label: 'Runtimes', value: 'Gemini API, Claude & local Ollama' }
    ],
    paragraphs: [
      'Building multi-turn prompt workflows that turn rough user input into structured, schema-validated drafts before submission.',
      'Shipped inside Smart College CMS on Render with Gemini-assisted drafting and evaluated alongside Claude and Ollama workflows.'
    ],
    linkLabel: 'Inspect Smart CMS in Selected Work',
    linkHref: '#work'
  },
  'cap-fullstack': {
    category: 'CAPABILITIES · END-TO-END SYSTEMS',
    title: 'Full-Stack Web Apps',
    tags: ['Python & Flask', 'React & Vite', 'PostgreSQL', 'Render'],
    preview: { src: './assets/projects/smart-cms-dashboard.webp', alt: 'Full-stack student complaint portal dashboard' },
    specs: [
      { label: 'Backend', value: 'Python (Flask) & REST triage queues' },
      { label: 'Frontend', value: 'React, HTML/CSS & responsive portals' },
      { label: 'Hosting', value: 'PostgreSQL on Render' }
    ],
    paragraphs: [
      'Shipping complete web applications from relational tables and API routes up to keyboard-accessible dashboards.',
      'Demonstrated live in QQGPT Smart College Complaint System (Flask + PostgreSQL deployed on Render).'
    ]
  },
  'cap-academic': {
    category: 'CAPABILITIES · CAMPUS WORKFLOWS & TRIAGE UI',
    title: 'Campus Workflows & Triage UI',
    tags: ['Student Intake', 'Tracking Codes', 'Admin Triage', 'Render Live'],
    preview: { src: './assets/projects/smart-cms-anonymous.webp', alt: 'QQGPT Smart College Complaint System anonymous intake deployed on Render' },
    specs: [
      { label: 'Portal', value: 'QQGPT Smart CMS on Render' },
      { label: 'Features', value: '12-char anonymous tracking, priority & notices' },
      { label: 'Deployment', value: 'GitHub source + live Render service' }
    ],
    paragraphs: [
      'Student and administrator workflows built around real college operations: anonymous intake protection, 12-character complaint tracking codes, notices, and review status updates.',
      'Backed by Flask routing, database persistence, and Gemini-assisted complaint drafting.'
    ],
    linkLabel: 'Inspect Smart CMS in Selected Work',
    linkHref: '#work'
  },
  'cap-systems': {
    category: 'CAPABILITIES · BACKEND & DATA WORKFLOWS',
    title: 'Backend APIs & Persistence',
    tags: ['Python & FastAPI', 'Java OOP', 'PostgreSQL', 'SQLite'],
    specs: [
      { label: 'Web & ML APIs', value: 'Flask portals & FastAPI endpoints' },
      { label: 'Core CS', value: 'Java OOP, JDBC SQLite, REST validation' },
      { label: 'Discipline', value: 'Auth guards, schema checks & status flows' }
    ],
    paragraphs: [
      'Designing structured backend request flows across Python (Flask and FastAPI inference endpoints) and Java 17 OOP + SQLite systems.',
      'Focused on deterministic validation, safe database transactions, and clear error states between server routes and UI clients.'
    ]
  },
  'cap-ui3d': {
    category: 'CAPABILITIES · INTERACTIVE WEBGL & A11Y',
    title: '3D Web & UI Engineering',
    tags: ['Three.js & GLB', 'HTML & CSS', 'View Timelines', 'WCAG A11y'],
    specs: [
      { label: '3D Pipeline', value: 'Self-hosted Three.js & GLB loader' },
      { label: 'Motion', value: 'CSS View Timelines & coverflow physics' },
      { label: 'Quality Gate', value: '44px tap targets & reduced-motion support' }
    ],
    paragraphs: [
      'Integrating interactive Three.js models (such as the bundled Acer Nitro 5 workstation in the hero) with crisp canvas UI overlays.',
      'Verified across 320px mobile through 1920px desktop viewports with keyboard navigation, semantic landmarks, and prefers-reduced-motion fallbacks.'
    ]
  }
});

const dialog = document.getElementById('project-dialog');
const dialogActionLink = document.getElementById('detail-repo-link') || dialog?.querySelector('.dialog-links a');
const dialogActionLabel = dialogActionLink?.querySelector('.m-btn__label');
const dialogLiveLink = document.getElementById('detail-live-link');
const dialogLiveLabel = dialogLiveLink?.querySelector('.m-btn__label');
const dialogPrevBtn = document.getElementById('detail-prev');
const dialogNextBtn = document.getElementById('detail-next');
const dialogCountEl = document.getElementById('detail-count');
const detailKeys = Object.keys(projectDetails);
let currentDetailIdx = 0;
let lastTrigger = null;

function openProjectDetail(key, triggerEl) {
  if (!dialog || typeof key !== 'string' || !Object.hasOwn(projectDetails, key)) return;
  const item = projectDetails[key];
  if (!item) return;
  currentDetailIdx = Math.max(0, detailKeys.indexOf(key));
  if (triggerEl) lastTrigger = triggerEl;

  document.getElementById('detail-cat').textContent = item.category;
  document.getElementById('detail-title').textContent = item.title;
  if (dialogCountEl) {
    dialogCountEl.textContent = `${String(currentDetailIdx + 1).padStart(2, '0')} / ${String(detailKeys.length).padStart(2, '0')}`;
  }
  if (dialogActionLink && dialogActionLabel) {
    if (isSafeHref(item.linkHref, true)) {
      const safeHref = item.linkHref.trim();
      const isInternal = safeHref.startsWith('#');
      dialogActionLink.hidden = false;
      dialogActionLink.href = safeHref;
      dialogActionLabel.textContent = item.linkLabel || 'View repo on GitHub';
      if (isInternal) {
        dialogActionLink.removeAttribute('target');
        dialogActionLink.removeAttribute('rel');
      } else {
        dialogActionLink.setAttribute('target', '_blank');
        dialogActionLink.setAttribute('rel', 'noopener noreferrer');
      }
    } else {
      dialogActionLink.hidden = true;
      dialogActionLink.removeAttribute('href');
    }
  }
  if (dialogLiveLink && dialogLiveLabel) {
    if (isSafeHref(item.liveHref)) {
      dialogLiveLink.hidden = false;
      dialogLiveLink.href = item.liveHref.trim();
      dialogLiveLabel.textContent = item.liveLabel || 'Open Live Demo';
    } else {
      dialogLiveLink.hidden = true;
      dialogLiveLink.removeAttribute('href');
    }
  }
  const body = document.getElementById('detail-body');
  body.replaceChildren();

  if (Array.isArray(item.tags) && item.tags.length) {
    const tagList = document.createElement('ul');
    tagList.className = 'dialog-tags';
    for (const t of item.tags) {
      const li = document.createElement('li');
      li.className = 'm-badge';
      li.textContent = t;
      tagList.append(li);
    }
    body.append(tagList);
  }

  if (item.preview?.src) {
    const fig = document.createElement('figure');
    fig.className = 'dialog-preview';
    fig.title = 'Click to expand or shrink preview';
    fig.tabIndex = 0;
    fig.setAttribute('role', 'button');
    fig.setAttribute('aria-pressed', 'false');
    const img = document.createElement('img');
    img.src = item.preview.src;
    img.alt = item.preview.alt || item.title;
    img.loading = 'eager';
    fig.append(img);
    const toggleZoom = () => {
      const zoomed = fig.classList.toggle('is-zoomed');
      fig.setAttribute('aria-pressed', String(zoomed));
    };
    fig.addEventListener('click', toggleZoom);
    fig.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        toggleZoom();
      }
    });
    body.append(fig);
  }

  if (Array.isArray(item.specs) && item.specs.length) {
    const specGrid = document.createElement('dl');
    specGrid.className = 'dialog-specs';
    for (const row of item.specs) {
      const cell = document.createElement('div');
      cell.className = 'dialog-spec';
      const dt = document.createElement('dt');
      dt.textContent = row.label;
      const dd = document.createElement('dd');
      dd.textContent = row.value;
      cell.append(dt, dd);
      specGrid.append(cell);
    }
    body.append(specGrid);
  }

  if (Array.isArray(item.paragraphs)) {
    for (const text of item.paragraphs) {
      const p = document.createElement('p');
      p.textContent = text;
      body.append(p);
    }
  }
  if (!dialog.open) {
    dialog.showModal();
    dialog.querySelector('.close')?.focus();
  } else {
    dialog.scrollTop = 0;
  }
}

if (dialog) {
  document.querySelectorAll('[data-project]').forEach(btn => {
    btn.addEventListener('click', () => {
      openProjectDetail(btn.dataset.project, btn);
    });
  });

  const stepDetail = delta => {
    if (!detailKeys.length) return;
    const nextIdx = (currentDetailIdx + delta + detailKeys.length) % detailKeys.length;
    openProjectDetail(detailKeys[nextIdx], lastTrigger);
  };
  dialogPrevBtn?.addEventListener('click', () => stepDetail(-1));
  dialogNextBtn?.addEventListener('click', () => stepDetail(1));

  const closeDialog = () => {
    if (dialog.open) dialog.close();
  };

  dialog.addEventListener('close', () => {
    lastTrigger?.focus();
  });
  dialog.querySelector('.close')?.addEventListener('click', closeDialog);
  dialogActionLink?.addEventListener('click', () => {
    if (dialogActionLink.getAttribute('href')?.startsWith('#')) dialog.close();
  });
  document.querySelectorAll('[data-detail-card]').forEach(card => {
    card.addEventListener('click', e => {
      if (e.target.closest('button, a')) return;
      card.querySelector('[data-project]')?.click();
    });
  });
  dialog.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeDialog();
    }
    else if (e.key === 'ArrowLeft' && !e.target.closest('a, .dialog-preview')) stepDetail(-1);
    else if (e.key === 'ArrowRight' && !e.target.closest('a, .dialog-preview')) stepDetail(1);
  });
  dialog.addEventListener('click', e => {
    const b = dialog.getBoundingClientRect();
    if (e.target === dialog && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)) {
      closeDialog();
    }
  });
}

/* 7. Interactive Contact, Clipboard Copy & Draft Helpers */
(() => {
  const stripCtrl = s => String(s || '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\u0080-\u009F\u2028\u2029\u202A-\u202E\u2066-\u2069]+/g, '');
  const cleanLine = (s, max = 120) => stripCtrl(s).replace(/[\t\r\n\u0085\u2028\u2029]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, max);
  const EMAIL_RE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
  const isValidEmail = email => {
    if (!email || email.length > 120 || !EMAIL_RE.test(email)) return false;
    const [local, domain] = email.split('@');
    if (!local || !domain || local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
    const tld = domain.slice(domain.lastIndexOf('.') + 1);
    return tld.length >= 2 && tld.length <= 24;
  };
  const ALLOWED_TOPICS = new Set([
    'AI or ML Internship',
    'Software Engineering Role',
    'Project Collaboration',
    'General Inquiry'
  ]);

  async function writeClipboard(text) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.setAttribute('aria-hidden', 'true');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.append(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } finally {
      ta.remove();
    }
    if (!ok) throw new Error('Clipboard unavailable');
    return true;
  }

  document.querySelectorAll('[data-copy-text]').forEach(btn => {
    let resetTimer = 0;
    btn.addEventListener('click', async e => {
      e.stopPropagation();
      const val = btn.dataset.copyText || '';
      if (!val) return;
      const labelNode = btn.querySelector('.m-btn__label') || btn;
      const original = btn.dataset.origLabel || labelNode.textContent;
      btn.dataset.origLabel = original;
      try {
        await writeClipboard(val);
        btn.classList.add('is-copied');
        labelNode.textContent = 'Copied!';
        const footerStatus = document.getElementById('footer-ping-status');
        if (btn.id === 'footer-copy-email' && footerStatus) {
          footerStatus.textContent = `Copied ${val} to clipboard.`;
        }
      } catch {
        labelNode.textContent = val;
      }
      if (resetTimer) clearTimeout(resetTimer);
      resetTimer = setTimeout(() => {
        btn.classList.remove('is-copied');
        labelNode.textContent = original;
      }, 1800);
    });
  });

  const form = document.getElementById('contact-form');
  const status = document.getElementById('contact-status');
  const copyDraftBtn = document.getElementById('contact-copy-msg-btn');

  function readValidatedContact() {
    if (!form || !status) return null;
    status.classList.remove('is-error');
    const getFieldVal = name => {
      const el = form.elements.namedItem(name);
      return el && 'value' in el ? el.value : '';
    };
    const safeName = cleanLine(getFieldVal('name'), 80);
    const safeEmail = cleanLine(getFieldVal('email'), 120);
    const safeCompany = cleanLine(getFieldVal('company'), 80);
    const rawTopic = cleanLine(getFieldVal('topic'), 60);
    const safeTopic = ALLOWED_TOPICS.has(rawTopic) ? rawTopic : 'General Inquiry';
    const safeMessage = stripCtrl(getFieldVal('message')).replace(/\r\n?/g, '\n').trim().slice(0, 1200);

    if (!safeName || !safeEmail || !safeMessage) {
      status.classList.add('is-error');
      status.textContent = 'Please enter your name, email address, and a short message.';
      return null;
    }
    if (!isValidEmail(safeEmail)) {
      status.classList.add('is-error');
      status.textContent = 'Please enter a valid email address so I can reply.';
      return null;
    }
    const subjectText = `[Portfolio] ${safeTopic} from ${safeName}${safeCompany ? ' (' + safeCompany + ')' : ''}`;
    const bodyText = `From: ${safeName} <${safeEmail}>\nOrganization: ${safeCompany || 'Not specified'}\nTopic: ${safeTopic}\n\n${safeMessage}`;
    return { safeTopic, subjectText, bodyText };
  }

  if (form && status) {
    form.addEventListener('submit', e => {
      e.preventDefault();
      const data = readValidatedContact();
      if (!data) return;
      const mailtoUrl = `mailto:syedmuzammilansar@gmail.com?subject=${encodeURIComponent(data.subjectText)}&body=${encodeURIComponent(data.bodyText)}`;
      if (mailtoUrl.length > 1850) {
        status.classList.add('is-error');
        status.textContent = 'Draft message is too long for a single email link. Use "Copy formatted draft" or shorten your note slightly.';
        return;
      }
      status.textContent = `Message prepared for syedmuzammilansar@gmail.com (${data.safeTopic}). Opening email client…`;
      window.location.href = mailtoUrl;
    });
  }

  copyDraftBtn?.addEventListener('click', async () => {
    const data = readValidatedContact();
    if (!data || !status) return;
    const formatted = `To: syedmuzammilansar@gmail.com\nSubject: ${data.subjectText}\n\n${data.bodyText}`;
    try {
      await writeClipboard(formatted);
      status.textContent = 'Formatted draft copied — paste directly into Gmail or your email app.';
    } catch {
      status.classList.add('is-error');
      status.textContent = 'Clipboard permission blocked; use Draft email message or copy syedmuzammilansar@gmail.com.';
    }
  });
})();

/* 8. Footer Aperture Fluid Cyan/Emerald Wave Visualizer */
(() => {
  const fCanvas = document.getElementById('footer-orb-canvas');
  if (!fCanvas) return;
  const ctx = fCanvas.getContext('2d');
  if (!ctx) return;

  function paintFooterOrb(timeMs) {
    const w = fCanvas.width;
    const h = fCanvas.height;
    const t = motionQuery.matches ? 0.8 : timeMs * 0.0007;
    const bg = ctx.createRadialGradient(w * 0.35, h * 0.32, w * 0.08, w * 0.5, h * 0.5, w * 0.6);
    bg.addColorStop(0, '#22d3ee');
    bg.addColorStop(0.45, '#164e63');
    bg.addColorStop(1, '#08090b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    for (let band = 0; band < 7; band++) {
      ctx.beginPath();
      const base = h * (0.18 + band * 0.11);
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 12) {
        const wave = Math.sin(x * 0.015 + t + band * 0.9) * 28 + Math.cos(x * 0.009 - t * 0.8 + band) * 16;
        ctx.lineTo(x, base + wave);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = band % 2 === 0 ? 'rgba(34, 211, 238, 0.16)' : 'rgba(52, 211, 153, 0.14)';
      ctx.fill();
    }
    ctx.restore();
  }

  let raf = 0;
  let footerVisible = false;
  const footerEl = document.getElementById('footer');
  function loop(now) {
    if (document.hidden || !footerVisible || motionQuery.matches) {
      raf = 0;
      return;
    }
    paintFooterOrb(now);
    raf = requestAnimationFrame(loop);
  }
  function ensureFooterLoop() {
    if (motionQuery.matches || document.hidden || !footerVisible) return;
    if (!raf) raf = requestAnimationFrame(loop);
  }
  paintFooterOrb(0);
  let footerObs = null;
  if (footerEl && 'IntersectionObserver' in window) {
    footerObs = new IntersectionObserver(entries => {
      footerVisible = entries[0]?.isIntersecting ?? false;
      if (footerVisible) ensureFooterLoop();
    }, { rootMargin: '120px' });
    footerObs.observe(footerEl);
  } else {
    footerVisible = true;
    ensureFooterLoop();
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && footerVisible) ensureFooterLoop();
  });
  addEventListener('pagehide', () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    footerObs?.disconnect();
  });
})();

/* 9. Preserved Interactive 3D Acer Nitro 5 Hero inside Onda Circular Aperture */
(() => {
  const stageHost = document.getElementById('hero-model');
  const canvas = document.getElementById('hero-canvas');
  const statusEl = document.getElementById('model-status');
  if (!stageHost || !canvas) return;

  function createScreenTexture() {
    const panel = document.createElement('canvas');
    panel.width = 1024;
    panel.height = 640;
    const ctx = panel.getContext('2d');

    ctx.fillStyle = '#08090b';
    ctx.fillRect(0, 0, 1024, 640);
    ctx.fillStyle = '#111317';
    ctx.fillRect(0, 0, 1024, 62);
    ctx.fillStyle = '#272b33';
    ctx.fillRect(0, 62, 1024, 1);

    ctx.fillStyle = '#22d3ee';
    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.fillText('QQGPT SMART CMS  /  RENDER LIVE', 44, 39);

    ctx.fillStyle = '#f5f7fa';
    ctx.font = '700 54px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText('Production monitor', 44, 152);

    ctx.font = '500 21px "JetBrains Mono", monospace';
    ctx.fillStyle = '#9ca3af';
    ctx.fillText('SERVICE', 46, 232);
    ctx.fillText('STACK', 350, 232);
    ctx.fillText('SIGNAL', 720, 232);

    for (const [idx, name, data] of [[0, 'QQGPT Portal', 'Flask · Postgres'], [1, 'Gemini Triage', 'AI Draft · Live']]) {
      const y = 290 + idx * 102;
      ctx.fillStyle = '#272b33';
      ctx.fillRect(44, y - 28, 936, 1);
      ctx.fillStyle = '#f5f7fa';
      ctx.font = '600 28px "Manrope", system-ui, sans-serif';
      ctx.fillText(name, 46, y + 22);
      ctx.fillStyle = '#d1d5db';
      ctx.font = '26px "Manrope", system-ui, sans-serif';
      ctx.fillText(data, 350, y + 22);

      ctx.strokeStyle = idx === 0 ? '#22d3ee' : '#34d399';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      for (let k = 0; k < 56; k++) {
        const xx = 720 + k * 4.5;
        const yy = y + 10 + 11 * Math.sin(k * 0.35 + idx) * Math.cos(k * 0.28);
        k ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy);
      }
      ctx.stroke();
    }

    ctx.fillStyle = '#34d399';
    ctx.fillRect(46, 536, 10, 10);
    ctx.fillStyle = '#d1d5db';
    ctx.font = '500 22px "JetBrains Mono", monospace';
    ctx.fillText('PRODUCTION BUILDS ONLINE', 72, 549);

    const tex = new THREE.CanvasTexture(panel);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.flipY = true;
    return tex;
  }

  try {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      if (statusEl) {
        statusEl.classList.remove('is-ready');
        statusEl.textContent = '3D view paused by graphics driver.';
      }
    });
    canvas.addEventListener('webglcontextrestored', () => {
      if (statusEl) statusEl.classList.add('is-ready');
      needsRender = true;
      ensureRenderLoop();
    });

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.85;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(-1.1, 0.9, 3.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.minPolarAngle = 0.45;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.target.set(0, 0, 0);
    controls.domElement.style.touchAction = 'pan-y';
    controls.saveState();

    scene.add(new THREE.AmbientLight(0xd1f7ff, 0.4));
    const key = new THREE.DirectionalLight(0xf5f7fa, 1.5);
    key.position.set(3.4, 4.5, 4);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x22d3ee, 0.55);
    fill.position.set(-3.8, 1.8, 2.6);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0x34d399, 0.65);
    rim.position.set(0, 3.2, -4.4);
    scene.add(rim);

    const pivot = new THREE.Group();
    scene.add(pivot);

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x20252d, metalness: 0.78, roughness: 0.34 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x47505e, metalness: 0.9, roughness: 0.24 });
    const grilleMat = new THREE.MeshStandardMaterial({ color: 0x101318, metalness: 0.35, roughness: 0.72 });
    const keyMat = new THREE.MeshStandardMaterial({ color: 0x171b22, metalness: 0.18, roughness: 0.56 });
    const glowKeyMat = new THREE.MeshStandardMaterial({ color: 0x28323e, emissive: 0x0d3640, emissiveIntensity: 0.65, metalness: 0.25, roughness: 0.45 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0x164e63, emissive: 0x0b2c38, metalness: 0.55, roughness: 0.32 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x0b0e13, roughness: 0.88 });
    const screenTex = createScreenTexture();
    const screenMat = new THREE.MeshBasicMaterial({ map: screenTex });
    const disposables = [bodyMat, metalMat, grilleMat, keyMat, glowKeyMat, accentMat, rubberMat, screenMat];

    let yaw = 0;
    let pitch = 0;
    let ptrX = 0;
    let ptrY = 0;
    let smoothX = 0;
    let smoothY = 0;
    let needsRender = true;
    let raf = 0;
    let heroVisible = true;
    const clock = new THREE.Clock();
    const heroEl = document.getElementById('hero');

    function renderLoop() {
      if (document.hidden || (!heroVisible && !needsRender)) {
        raf = 0;
        return;
      }
      const reduced = motionQuery.matches;
      const elapsed = reduced ? 0 : clock.getElapsedTime();
      if (!reduced && heroVisible) {
        smoothX += (ptrX - smoothX) * 0.06;
        smoothY += (ptrY - smoothY) * 0.06;
        needsRender = true;
      }
      pivot.rotation.y = (reduced ? 0.12 : -0.16 + Math.sin(elapsed * 0.45) * 0.06) + yaw + smoothX * 0.12;
      pivot.rotation.x = 0.04 + pitch + smoothY * 0.06;
      pivot.position.y = reduced ? 0 : Math.sin(elapsed * 1.1) * 0.014;
      const moved = controls.update();
      if (needsRender || moved) {
        renderer.render(scene, camera);
        needsRender = false;
      }
      if (reduced && !moved) {
        raf = 0;
        return;
      }
      raf = requestAnimationFrame(renderLoop);
    }

    function ensureRenderLoop() {
      if (document.hidden || (!heroVisible && !needsRender)) return;
      if (!raf) raf = requestAnimationFrame(renderLoop);
    }

    new GLTFLoader().load(
      './laptop_acer_nitro_5.glb',
      gltf => {
        const model = gltf.scene;
        model.traverse(child => {
          if (!child.isMesh) return;
          disposables.push(child.geometry);
          const origMats = Array.isArray(child.material) ? child.material : [child.material];
          for (const m of origMats) {
            if (m && !disposables.includes(m)) disposables.push(m);
          }
          const name = (child.material?.name || '').toLowerCase();
          if (name === 'tela_note') child.material = screenMat;
          else if (name === 'tecla_luminosa') child.material = glowKeyMat;
          else if (name.includes('tecla')) child.material = keyMat;
          else if (name.includes('red')) child.material = accentMat;
          else if (name === 'metalico' || name === 'usb_conec' || name === 'plug_hdmi') child.material = metalMat;
          else if (name === 'grade_preta' || name === 'borrachas') child.material = grilleMat;
          else if (name === 'camera' || name === 'lente_camera' || name === 'usb_fundo') child.material = rubberMat;
          else child.material = bodyMat;
        });
        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const scale = 1.65 / (Math.max(size.x, size.y, size.z) || 8);
        model.position.sub(center).multiplyScalar(scale);
        model.scale.setScalar(scale);
        pivot.add(model);
        statusEl?.classList.add('is-ready');
        needsRender = true;
        ensureRenderLoop();
      },
      xhr => {
        if (xhr.total > 0 && statusEl) {
          statusEl.textContent = 'Loading 3D Nitro 5… ' + Math.min(100, Math.round((xhr.loaded / xhr.total) * 100)) + '%';
        }
      },
      err => {
        console.error('GLB load failed:', err);
        if (statusEl) {
          statusEl.textContent = location.protocol === 'file:'
            ? '3D model unavailable over file://'
            : '3D model failed to load.';
        }
      }
    );

    addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      ptrX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      ptrY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    }, { passive: true });

    function resizeCanvas() {
      const w = stageHost.clientWidth;
      const h = stageHost.clientHeight;
      if (!w || !h) return;
      const aspect = w / h;
      camera.aspect = aspect;
      camera.fov = aspect < 0.95 ? Math.min(48, Math.max(34, 34 / Math.pow(aspect, 0.52))) : 34;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      needsRender = true;
      ensureRenderLoop();
    }
    const stageResizeObs = new ResizeObserver(resizeCanvas);
    stageResizeObs.observe(stageHost);
    resizeCanvas();

    controls.addEventListener('change', () => {
      needsRender = true;
      ensureRenderLoop();
    });

    stageHost.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home'].includes(e.key)) return;
      e.preventDefault();
      if (e.key === 'Home') {
        controls.reset();
        yaw = 0;
        pitch = 0;
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        yaw += e.key === 'ArrowLeft' ? -0.18 : 0.18;
      } else {
        pitch = clamp(pitch + (e.key === 'ArrowUp' ? -0.1 : 0.1), -0.35, 0.45);
      }
      needsRender = true;
      ensureRenderLoop();
    });

    let heroObs = null;
    if (heroEl && 'IntersectionObserver' in window) {
      heroObs = new IntersectionObserver(entries => {
        heroVisible = entries[0]?.isIntersecting ?? true;
        if (heroVisible) {
          needsRender = true;
          ensureRenderLoop();
        }
      }, { rootMargin: '120px' });
      heroObs.observe(heroEl);
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && heroVisible) ensureRenderLoop();
    });
    ensureRenderLoop();

    addEventListener('pagehide', () => {
      cancelAnimationFrame(raf);
      stageResizeObs.disconnect();
      heroObs?.disconnect();
      controls.dispose();
      screenTex.dispose();
      envRT.dispose();
      pmrem.dispose();
      disposables.forEach(d => d.dispose?.());
      renderer.dispose();
    });
  } catch (err) {
    console.error('WebGL init failed:', err);
    if (statusEl) statusEl.textContent = 'WebGL unavailable in this browser.';
  }
})();

/* 10. Scoped Navigation Tabs Controller (#spotlight-nav only, sliding pill without overhead falling light) */
(() => {
  const nav = document.getElementById('spotlight-nav');
  if (!nav) return;
  const tabs = [...nav.querySelectorAll('a[href^="#"]')];
  if (!tabs.length) return;

  let activeIdx = 0;
  let hoverIdx = -1;
  let rects = [];
  let clickLockUntil = 0;

  // Independent leading & trailing edge spring physics
  let leadX = 0;
  let leadV = 0;
  let trailX = 0;
  let trailV = 0;
  let targetLeft = 0;
  let targetRight = 0;

  // Hover glass pill springs
  let hoverLeft = 0;
  let hoverLeftV = 0;
  let hoverRight = 0;
  let hoverRightV = 0;
  let hoverAlpha = 0;

  let rafId = 0;
  let lastTs = 0;

  function measureTabs() {
    const nr = nav.getBoundingClientRect();
    const sx = nav.scrollLeft || 0;
    rects = tabs.map(a => {
      const r = a.getBoundingClientRect();
      return {
        left: r.left - nr.left + sx,
        right: r.right - nr.left + sx,
        width: r.width
      };
    });
    if (rects[activeIdx]) {
      targetLeft = rects[activeIdx].left;
      targetRight = rects[activeIdx].right;
      if (!leadX && !trailX) {
        leadX = targetRight;
        trailX = targetLeft;
        hoverLeft = targetLeft;
        hoverRight = targetRight;
      }
    }
    applyCssVars();
  }

  function setActiveTab(idx) {
    if (idx < 0 || idx >= tabs.length) return;
    activeIdx = idx;
    tabs.forEach((a, i) => {
      const on = i === activeIdx;
      a.classList.toggle('is-active', on);
      if (on) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    });
    const nr = nav.getBoundingClientRect();
    const sx = nav.scrollLeft || 0;
    rects = tabs.map(a => {
      const r = a.getBoundingClientRect();
      return { left: r.left - nr.left + sx, right: r.right - nr.left + sx, width: r.width };
    });
    if (rects[activeIdx]) {
      targetLeft = rects[activeIdx].left;
      targetRight = rects[activeIdx].right;
      if (nav.scrollWidth > nav.clientWidth + 2) {
        const targetScroll = Math.max(
          0,
          Math.min(
            nav.scrollWidth - nav.clientWidth,
            rects[activeIdx].left - (nav.clientWidth - rects[activeIdx].width) * 0.5
          )
        );
        nav.scrollTo({ left: targetScroll, behavior: motionQuery.matches ? 'auto' : 'smooth' });
      }
    }
  }

  function applyCssVars() {
    const pillLeft = Math.min(trailX, leadX);
    const pillRight = Math.max(trailX, leadX);
    const pillW = Math.max(24, pillRight - pillLeft);
    nav.style.setProperty('--spot-active-x', pillLeft.toFixed(2) + 'px');
    nav.style.setProperty('--spot-active-w', pillW.toFixed(2) + 'px');
    nav.style.setProperty('--spot-hover-x', hoverLeft.toFixed(2) + 'px');
    nav.style.setProperty('--spot-hover-w', Math.max(24, hoverRight - hoverLeft).toFixed(2) + 'px');
    nav.style.setProperty('--spot-hover-o', hoverAlpha.toFixed(3));
  }

  function stepSpring(pos, vel, target, stiffness, damping, dt) {
    const force = (target - pos) * stiffness;
    const nextVel = (vel + force * dt) * Math.exp(-damping * dt);
    const nextPos = pos + nextVel * dt;
    return [nextPos, nextVel];
  }

  function tick(nowMs) {
    const dt = lastTs ? Math.min(0.032, (nowMs - lastTs) / 1000) : 0.016;
    lastTs = nowMs;
    const reduced = motionQuery.matches;

    if (reduced) {
      leadX = targetRight;
      trailX = targetLeft;
      leadV = 0;
      trailV = 0;
      hoverLeft = hoverIdx >= 0 && rects[hoverIdx] ? rects[hoverIdx].left : targetLeft;
      hoverRight = hoverIdx >= 0 && rects[hoverIdx] ? rects[hoverIdx].right : targetRight;
      hoverAlpha = hoverIdx >= 0 ? 1 : 0;
      applyCssVars();
      rafId = 0;
      return;
    }

    const currCenter = (leadX + trailX) * 0.5;
    const nextCenter = (targetLeft + targetRight) * 0.5;
    const movingRight = nextCenter >= currCenter;

    [leadX, leadV] = stepSpring(
      leadX, leadV, targetRight,
      movingRight ? 420 : 270,
      movingRight ? 28 : 24,
      dt
    );
    [trailX, trailV] = stepSpring(
      trailX, trailV, targetLeft,
      movingRight ? 270 : 420,
      movingRight ? 24 : 28,
      dt
    );

    const hTargetL = hoverIdx >= 0 && rects[hoverIdx] ? rects[hoverIdx].left : targetLeft;
    const hTargetR = hoverIdx >= 0 && rects[hoverIdx] ? rects[hoverIdx].right : targetRight;
    [hoverLeft, hoverLeftV] = stepSpring(hoverLeft, hoverLeftV, hTargetL, 310, 26, dt);
    [hoverRight, hoverRightV] = stepSpring(hoverRight, hoverRightV, hTargetR, 310, 26, dt);
    const hOpacityTarget = hoverIdx >= 0 && hoverIdx !== activeIdx ? 1 : 0;
    hoverAlpha += (hOpacityTarget - hoverAlpha) * clamp(dt * 14, 0, 1);

    applyCssVars();

    const settled =
      Math.abs(targetRight - leadX) < 0.05 && Math.abs(leadV) < 0.2 &&
      Math.abs(targetLeft - trailX) < 0.05 && Math.abs(trailV) < 0.2 &&
      Math.abs(hTargetL - hoverLeft) < 0.05 && Math.abs(hoverLeftV) < 0.2 &&
      Math.abs(hTargetR - hoverRight) < 0.05 && Math.abs(hoverRightV) < 0.2 &&
      Math.abs(hOpacityTarget - hoverAlpha) < 0.005;

    if (settled) {
      leadX = targetRight;
      trailX = targetLeft;
      leadV = 0;
      trailV = 0;
      hoverLeft = hTargetL;
      hoverRight = hTargetR;
      hoverLeftV = 0;
      hoverRightV = 0;
      hoverAlpha = hOpacityTarget;
      applyCssVars();
      rafId = 0;
      return;
    }

    rafId = requestAnimationFrame(tick);
  }

  function ensureLoop() {
    if (motionQuery.matches) {
      tick(performance.now());
    } else if (!rafId && !document.hidden) {
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  // Pointer & keyboard listeners
  tabs.forEach((tab, idx) => {
    tab.addEventListener('pointerenter', () => {
      hoverIdx = idx;
      ensureLoop();
    });
    tab.addEventListener('focus', () => {
      hoverIdx = idx;
      ensureLoop();
    });
    tab.addEventListener('blur', () => {
      if (hoverIdx === idx) hoverIdx = -1;
      ensureLoop();
    });
    tab.addEventListener('click', () => {
      clickLockUntil = performance.now() + 1500;
      sectionMap[idx]?.el?.querySelectorAll('[data-8b-motion]').forEach(el => el.classList.add('is-in'));
      setActiveTab(idx);
      ensureLoop();
    });
  });

  nav.addEventListener('pointerleave', () => {
    hoverIdx = -1;
    ensureLoop();
  });

  // Scroll-spy synchronization with actual section visibility
  const sectionMap = tabs.map((tab, idx) => ({
    idx,
    el: document.querySelector(tab.getAttribute('href'))
  })).filter(item => item.el);

  let scrollSpyRaf = 0;
  function runScrollSpy() {
    scrollSpyRaf = 0;
    if (performance.now() < clickLockUntil || !sectionMap.length) return;
    const mid = window.innerHeight * 0.36;
    let chosen = 0;
    for (const item of sectionMap) {
      const r = item.el.getBoundingClientRect();
      if (r.top <= mid) chosen = item.idx;
    }
    if (chosen !== activeIdx) {
      setActiveTab(chosen);
      ensureLoop();
    }
  }
  function syncActiveFromScroll() {
    if (!scrollSpyRaf) scrollSpyRaf = requestAnimationFrame(runScrollSpy);
  }

  const ro = new ResizeObserver(() => {
    measureTabs();
    ensureLoop();
  });
  ro.observe(nav);
  document.fonts?.ready.then(() => {
    measureTabs();
    ensureLoop();
  });

  addEventListener('scroll', syncActiveFromScroll, { passive: true });
  addEventListener('visibilitychange', () => {
    if (document.hidden && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    } else if (!document.hidden) {
      ensureLoop();
    }
  });
  motionQuery.addEventListener?.('change', ensureLoop);
  addEventListener('pagehide', () => {
    if (rafId) cancelAnimationFrame(rafId);
    if (scrollSpyRaf) cancelAnimationFrame(scrollSpyRaf);
    ro.disconnect();
    removeEventListener('scroll', syncActiveFromScroll);
  });

  measureTabs();
  syncActiveFromScroll();
  ensureLoop();
})();

/* 11. Scoped Hyperiux Shiny Button Cursor Illumination & Elias Editorial Hero Controller */
(() => {
  const finePointerQuery = matchMedia('(hover: hover) and (pointer: fine)');
  const compositionQuery = matchMedia('(min-width: 1024px) and (min-aspect-ratio: 5/4)');

  /* 11a. Hyperiux Shiny Button button-local CSS cursor tracking (no permanent loop) */
  document.querySelectorAll('.m-shiny-btn').forEach(btn => {
    const updateSpot = e => {
      if (motionQuery.matches || !finePointerQuery.matches || btn.disabled) return;
      const r = btn.getBoundingClientRect();
      if (!r.width || !r.height) return;
      btn.style.setProperty('--sx', (e.clientX - r.left).toFixed(1) + 'px');
      btn.style.setProperty('--sy', (e.clientY - r.top).toFixed(1) + 'px');
      btn.style.setProperty('--so', '1');
    };
    const resetSpot = () => btn.style.setProperty('--so', '0');
    btn.addEventListener('pointerenter', updateSpot, { passive: true });
    btn.addEventListener('pointermove', updateSpot, { passive: true });
    btn.addEventListener('pointerleave', resetSpot, { passive: true });
    btn.addEventListener('blur', resetSpot, { passive: true });
  });

  const hero = document.getElementById('hero');
  const canvasEl = document.getElementById('ea-canvas');
  if (!hero || !canvasEl) return;

  /* Exact Elias easing and timing specifications */
  const EASE_STR = 'cubic-bezier(0.16, 1, 0.3, 1)';
  const SWEEP_EASE_STR = 'cubic-bezier(0.76, 0, 0.24, 1)';
  const EA_DEFAULT_SPLASH = {
    drawAt: 0.1,
    drawDuration: 0.75,
    floodAt: 0.7,
    floodDuration: 0.65,
    openAt: 1.4,
    openDuration: 0.85,
    fontTimeout: 1.2
  };
  const EA_MOTION = {
    delays: { nav: 0, first: 0.1, last: 0.25, portrait: 0.4, pad: 0.7, intro: 0.8, socials: 1.15 },
    letterStagger: 0.055,
    letterDuration: 1.05,
    depth: { portrait: 14, first: 6, last: 9 },
    letter: { perCharacter: 0.075, pauseAfterPunctuation: 0.36, beforeSeal: 1.4, press: 0.8, sealHold: 4.8 },
    spotlight: { radius: 145, readyAfter: 2.1 }
  };

  const cubicAt = (p1x, p1y, p2x, p2y, t) => {
    const u = clamp(t, 0, 1);
    const cx = 3 * p1x;
    const bx = 3 * (p2x - p1x) - cx;
    const ax = 1 - cx - bx;
    const cy = 3 * p1y;
    const by = 3 * (p2y - p1y) - cy;
    const ay = 1 - cy - by;
    let x = u;
    for (let i = 0; i < 5; i++) {
      const curX = ((ax * x + bx) * x + cx) * x - u;
      const dX = (3 * ax * x + 2 * bx) * x + cx;
      if (Math.abs(curX) < 1e-4 || Math.abs(dX) < 1e-4) break;
      x = clamp(x - curX / dX, 0, 1);
    }
    return ((ay * x + by) * x + cy) * x;
  };
  const easeOut = t => cubicAt(0.16, 1, 0.3, 1, t);
  const easeSweep = t => cubicAt(0.76, 0, 0.24, 1, t);

  /* Kerning compensation for letter-masked display lines (solid + ink outline alignment) */
  const firstBase = document.getElementById('ea-name-first-base');
  const lastBase = document.getElementById('ea-name-last-base');
  const firstInk = document.getElementById('ea-name-first-ink');
  const lastInk = document.getElementById('ea-name-last-ink');
  const letterSpans = [];

  function measureKerning(el, word) {
    const ctx2d = document.createElement('canvas').getContext('2d');
    if (!ctx2d || !el) return [];
    const cs = getComputedStyle(el);
    const shown = word.toUpperCase();
    ctx2d.font = `${cs.fontWeight} 100px ${cs.fontFamily}`;
    const w = val => ctx2d.measureText(val).width;
    return [...shown].map((ch, i) => {
      const next = shown[i + 1];
      return next ? (w(ch + next) - w(ch) - w(next)) / 100 : 0;
    });
  }

  function buildMaskedWord(targetEl, delay, from, reverse, animateEntrance) {
    if (!targetEl) return [];
    const word = targetEl.dataset.word || '';
    const letters = [...word];
    const offset = from === 'below' ? '105%' : '-105%';
    const masks = [];
    targetEl.replaceChildren();
    letters.forEach((ch, idx) => {
      const order = reverse ? letters.length - 1 - idx : idx;
      const mask = document.createElement('span');
      mask.className = 'ea-letter-mask';
      const glyph = document.createElement('span');
      glyph.className = 'ea-letter-glyph';
      glyph.textContent = ch;
      if (animateEntrance) {
        glyph.dataset.fromOffset = offset;
        glyph.dataset.delay = (delay + order * EA_MOTION.letterStagger).toFixed(4);
        if (!motionQuery.matches) {
          glyph.style.transform = `translateY(${offset})`;
        }
        letterSpans.push(glyph);
      }
      mask.append(glyph);
      targetEl.append(mask);
      masks.push(mask);
    });
    return masks;
  }

  if (firstInk) firstInk.dataset.word = 'MUZAMMIL';
  if (lastInk) lastInk.dataset.word = 'ANSAR';
  const firstMasks = buildMaskedWord(firstBase, EA_MOTION.delays.first, 'below', false, true);
  const lastMasks = buildMaskedWord(lastBase, EA_MOTION.delays.last, 'above', true, true);
  const firstInkMasks = buildMaskedWord(firstInk, 0, 'below', false, false);
  const lastInkMasks = buildMaskedWord(lastInk, 0, 'above', true, false);

  function syncDisplayMetrics() {
    const applyKerning = (el, masks, twinMasks, word) => {
      const ks = measureKerning(el, word);
      masks.forEach((m, i) => {
        const val = ks[i] ? `${ks[i].toFixed(4)}em` : '';
        m.style.marginRight = val;
        if (twinMasks[i]) twinMasks[i].style.marginRight = val;
      });
    };
    applyKerning(firstBase, firstMasks, firstInkMasks, 'MUZAMMIL');
    applyKerning(lastBase, lastMasks, lastInkMasks, 'ANSAR');

    /* Fit SVG splash name inside viewBox without horizontal clipping */
    const splashOut1 = document.getElementById('ea-splash-out-1');
    const splashFill1 = document.getElementById('ea-splash-fill-1');
    const splashOut2 = document.getElementById('ea-splash-out-2');
    const splashFill2 = document.getElementById('ea-splash-fill-2');
    const ctx2d = document.createElement('canvas').getContext('2d');
    if (ctx2d && splashOut1 && firstBase) {
      const cs = getComputedStyle(firstBase);
      ctx2d.font = `${cs.fontWeight} 188px ${cs.fontFamily}`;
      const mW = ctx2d.measureText('MUZAMMIL').width + 24;
      if (mW > 930) {
        const fitSize = Math.floor(188 * (920 / mW));
        [splashOut1, splashFill1, splashOut2, splashFill2].forEach(el => el?.setAttribute('font-size', String(fitSize)));
      }
    }
  }

  /* Set initial pre-entrance hero states (skipped automatically if reduced motion) */
  const portraitWrap = document.getElementById('ea-portrait-wrap');
  const portraitParallax = document.getElementById('ea-portrait-parallax');
  const introLines = [...document.querySelectorAll('#ea-intro-headline .ea-hl-line')];
  const introRule = document.getElementById('ea-intro-rule');
  const introDesc = document.getElementById('ea-intro-desc');
  const introActions = document.getElementById('ea-intro-actions');
  const statementEl = document.getElementById('statement');
  const socialItems = [...document.querySelectorAll('#ea-socials > li')];

  function setPreEntranceState(immediate) {
    if (immediate) {
      letterSpans.forEach(g => { g.style.transition = 'none'; g.style.transform = 'translateY(0%)'; });
      if (portraitWrap) { portraitWrap.style.transition = 'none'; portraitWrap.style.clipPath = 'inset(0% 0% 0% 0%)'; portraitWrap.style.transform = 'scale(1)'; }
      introLines.forEach(l => { l.style.opacity = '1'; l.style.clipPath = 'none'; l.style.transform = 'none'; });
      introRule && (introRule.style.transform = 'scaleX(1)');
      introDesc && (introDesc.style.opacity = '1', introDesc.style.transform = 'none');
      introActions && (introActions.style.opacity = '1', introActions.style.transform = 'none');
      socialItems.forEach(li => { li.style.opacity = '1'; li.style.transform = 'none'; });
      return;
    }
    if (portraitWrap) {
      portraitWrap.style.clipPath = 'inset(100% 0% 0% 0%)';
      portraitWrap.style.transform = 'scale(1.06)';
    }
    const setWrittenHidden = el => {
      if (!el) return;
      el.style.opacity = '0';
      el.style.transform = 'translateY(0.45em)';
      el.style.clipPath = 'inset(0% 0% 100% 0%)';
    };
    introLines.forEach(setWrittenHidden);
    if (introRule) introRule.style.transform = 'scaleX(0)';
    if (introDesc) { introDesc.style.opacity = '0'; introDesc.style.transform = 'translateY(10px)'; }
    if (introActions) { introActions.style.opacity = '0'; introActions.style.transform = 'translateY(10px)'; }
    socialItems.forEach((li, idx) => {
      li.style.opacity = '0';
      if (idx % 2 === 0) li.style.transform = 'translateY(8px)';
    });
  }

  /* Phase B Coordinated Entrance Timeline (fires synchronously when aperture starts opening) */
  let entranceStarted = false;
  let spotReady = false;
  let spotReadyTimer = 0;

  function startHeroEntrance(instant) {
    if (entranceStarted && !instant) return;
    entranceStarted = true;
    if (instant || motionQuery.matches) {
      setPreEntranceState(true);
      spotReady = !motionQuery.matches;
      window.dispatchEvent(new CustomEvent('ea:entrance-done'));
      startInteractiveLoops();
      return;
    }

    const d = EA_MOTION.delays;
    letterSpans.forEach(g => {
      g.style.transition = `transform ${EA_MOTION.letterDuration}s ${EASE_STR} ${g.dataset.delay}s`;
      g.style.transform = 'translateY(0%)';
    });

    if (portraitWrap) {
      portraitWrap.style.transition = `clip-path 1.3s ${EASE_STR} ${d.portrait}s, transform 1.3s ${EASE_STR} ${d.portrait}s`;
      portraitWrap.style.clipPath = 'inset(0% 0% 0% 0%)';
      portraitWrap.style.transform = 'scale(1)';
    }

    const revealWritten = (el, delay, dur) => {
      if (!el) return;
      el.style.transition = `opacity ${dur}s ${EASE_STR} ${delay}s, transform ${dur}s ${EASE_STR} ${delay}s, clip-path ${dur}s ${EASE_STR} ${delay}s`;
      el.style.opacity = '1';
      el.style.transform = 'translateY(0em)';
      el.style.clipPath = 'inset(-20% -5% -35% -5%)';
    };
    introLines.forEach((l, i) => revealWritten(l, d.intro + 0.1 + i * 0.09, 1));

    if (introRule) {
      introRule.style.transition = `transform 0.9s ${EASE_STR} ${d.intro + 0.45}s`;
      introRule.style.transform = 'scaleX(1)';
    }
    if (introDesc) {
      introDesc.style.transition = `opacity 0.9s ${EASE_STR} ${d.intro + 0.55}s, transform 0.9s ${EASE_STR} ${d.intro + 0.55}s`;
      introDesc.style.opacity = '1';
      introDesc.style.transform = 'translateY(0px)';
    }
    if (introActions) {
      introActions.style.transition = `opacity 0.9s ${EASE_STR} ${d.intro + 0.65}s, transform 0.9s ${EASE_STR} ${d.intro + 0.65}s`;
      introActions.style.opacity = '1';
      introActions.style.transform = 'translateY(0px)';
    }

    socialItems.forEach((li, step) => {
      const sd = (d.socials + step * 0.07).toFixed(3);
      li.style.transition = `opacity 0.8s ${EASE_STR} ${sd}s, transform 0.8s ${EASE_STR} ${sd}s`;
      li.style.opacity = '1';
      li.style.transform = 'translateY(0px)';
    });

    spotReadyTimer = window.setTimeout(() => {
      spotReady = true;
      window.dispatchEvent(new CustomEvent('ea:entrance-done'));
      startInteractiveLoops();
    }, EA_MOTION.spotlight.readyAfter * 1000);
  }

  /* Phase A Hero-Local InkSplash Opening Reveal */
  const splashEl = document.getElementById('ea-splash');
  const wipeRect = document.getElementById('ea-splash-wipe-rect');
  const floodCircle = document.getElementById('ea-splash-flood-circle');
  let splashOpened = false;
  let splashDone = false;
  let splashRaf = 0;

  function completeSplashImmediately() {
    if (splashDone) return;
    splashDone = true;
    if (splashRaf) cancelAnimationFrame(splashRaf);
    if (splashEl) splashEl.hidden = true;
    document.documentElement.removeAttribute('data-8b-splash');
    startHeroEntrance(true);
  }

  function triggerApertureOpen() {
    if (splashOpened) return;
    splashOpened = true;
    startHeroEntrance(false);

    if (motionQuery.matches || !splashEl) {
      completeSplashImmediately();
      return;
    }

    const radius = Math.hypot(hero.clientWidth || window.innerWidth, hero.clientHeight || window.innerHeight) / 2 + 32;
    const startMs = performance.now();
    const durMs = EA_DEFAULT_SPLASH.openDuration * 1000;

    function stepHole(now) {
      if (splashDone) return;
      const p = clamp((now - startMs) / durMs, 0, 1);
      const r = easeSweep(p) * radius;
      splashEl.style.setProperty('--ea-hole', r.toFixed(1) + 'px');
      if (p < 1) {
        splashRaf = requestAnimationFrame(stepHole);
      } else {
        splashDone = true;
        splashEl.hidden = true;
        document.documentElement.removeAttribute('data-8b-splash');
        window.dispatchEvent(new CustomEvent('ea:entrance-done'));
      }
    }
    splashRaf = requestAnimationFrame(stepHole);
  }

  function runSplashSequence() {
    document.documentElement.dispatchEvent(new CustomEvent('ea:splash-claimed'));
    if (motionQuery.matches || !splashEl) {
      completeSplashImmediately();
      return;
    }
    setPreEntranceState(false);

    const fontWait = new Promise(resolve => window.setTimeout(resolve, EA_DEFAULT_SPLASH.fontTimeout * 1000));
    const fontsReady = document.fonts?.ready || Promise.resolve();

    Promise.race([fontsReady, fontWait]).then(() => {
      syncDisplayMetrics();
      if (splashDone || splashOpened) return;
      splashEl.classList.add('is-tracing');

      if (wipeRect) wipeRect.setAttribute('width', '0');
      if (floodCircle) {
        floodCircle.setAttribute('cx', '-260');
        floodCircle.setAttribute('r', '70');
      }

      const t0 = performance.now();
      let openScheduled = false;

      function stepSplash(now) {
        if (splashOpened || splashDone) return;
        const elapsed = (now - t0) / 1000;

        /* Phase 1: Outline trace wipe from left to right */
        if (wipeRect) {
          const dtDraw = clamp((elapsed - EA_DEFAULT_SPLASH.drawAt) / EA_DEFAULT_SPLASH.drawDuration, 0, 1);
          wipeRect.setAttribute('width', (1000 * easeOut(dtDraw)).toFixed(2));
        }

        /* Phase 2: Circular expanding light sweep filling solid letters */
        if (floodCircle) {
          const dtFlood = clamp((elapsed - EA_DEFAULT_SPLASH.floodAt) / EA_DEFAULT_SPLASH.floodDuration, 0, 1);
          const f = easeSweep(dtFlood);
          const cx = -260 + 760 * f;
          const cr = 70 + 690 * f;
          floodCircle.setAttribute('cx', cx.toFixed(2));
          floodCircle.setAttribute('r', cr.toFixed(2));
        }

        if (!openScheduled && elapsed >= EA_DEFAULT_SPLASH.openAt) {
          openScheduled = true;
          triggerApertureOpen();
          return;
        }
        splashRaf = requestAnimationFrame(stepSplash);
      }
      splashRaf = requestAnimationFrame(stepSplash);
    });
  }

  /* Phase C.1: Spring-driven Cursor Spotlight (radius 145px) & 3-Layer Depth Parallax */
  function stepSpring(pos, vel, target, stiffness, damping, mass, dt) {
    const force = (target - pos) * stiffness - vel * damping;
    const nextVel = vel + (force / mass) * dt;
    const nextPos = pos + nextVel * dt;
    return [nextPos, nextVel];
  }

  let ptrNormX = 0;
  let ptrNormY = 0;
  let depthX = 0;
  let depthVX = 0;
  let depthY = 0;
  let depthVY = 0;

  let spotTargetX = 0;
  let spotTargetY = 0;
  let spotCurX = 0;
  let spotVX = 0;
  let spotCurY = 0;
  let spotVY = 0;
  let spotRadius = 0;
  let spotTargetRadius = 0;
  let spotActive = false;

  let pointerRaf = 0;
  let lastPtrTs = 0;

  function renderPointerFrame(now) {
    const dt = lastPtrTs ? Math.min(0.032, (now - lastPtrTs) / 1000) : 0.016;
    lastPtrTs = now;

    if (motionQuery.matches || !finePointerQuery.matches || hero.classList.contains('is-offscreen') || document.hidden) {
      pointerRaf = 0;
      return;
    }

    [depthX, depthVX] = stepSpring(depthX, depthVX, ptrNormX, 50, 18, 0.9, dt);
    [depthY, depthVY] = stepSpring(depthY, depthVY, ptrNormY, 50, 18, 0.9, dt);

    [spotCurX, spotVX] = stepSpring(spotCurX, spotVX, spotTargetX, 380, 36, 0.6, dt);
    [spotCurY, spotVY] = stepSpring(spotCurY, spotVY, spotTargetY, 380, 36, 0.6, dt);
    spotRadius += (spotTargetRadius - spotRadius) * clamp(dt * (spotTargetRadius > 0 ? 7 : 9), 0, 1);

    const fx = depthX * -EA_MOTION.depth.first;
    const fy = depthY * -EA_MOTION.depth.first * 0.4;
    const lx = depthX * -EA_MOTION.depth.last;
    const ly = depthY * -EA_MOTION.depth.last * 0.3;
    const px = depthX * EA_MOTION.depth.portrait;

    hero.style.setProperty('--px-first-x', fx.toFixed(2) + 'px');
    hero.style.setProperty('--px-first-y', fy.toFixed(2) + 'px');
    hero.style.setProperty('--px-last-x', lx.toFixed(2) + 'px');
    hero.style.setProperty('--px-last-y', ly.toFixed(2) + 'px');
    hero.style.setProperty('--px-portrait-x', px.toFixed(2) + 'px');

    canvasEl.style.setProperty('--ea-spot-x', spotCurX.toFixed(1) + 'px');
    canvasEl.style.setProperty('--ea-spot-y', spotCurY.toFixed(1) + 'px');
    canvasEl.style.setProperty('--ea-spot-r', (spotRadius < 0.4 ? 0 : spotRadius).toFixed(1) + 'px');

    const settled =
      Math.abs(depthX - ptrNormX) < 0.002 &&
      Math.abs(depthY - ptrNormY) < 0.002 &&
      Math.abs(depthVX) < 0.004 &&
      Math.abs(depthVY) < 0.004 &&
      Math.abs(spotCurX - spotTargetX) < 0.25 &&
      Math.abs(spotCurY - spotTargetY) < 0.25 &&
      Math.abs(spotRadius - spotTargetRadius) < 0.3;

    if (!settled) {
      pointerRaf = requestAnimationFrame(renderPointerFrame);
    } else {
      pointerRaf = 0;
    }
  }

  function ensurePointerLoop() {
    if (!pointerRaf && !motionQuery.matches && finePointerQuery.matches) {
      lastPtrTs = 0;
      pointerRaf = requestAnimationFrame(renderPointerFrame);
    }
  }

  hero.addEventListener('pointermove', e => {
    if (motionQuery.matches || !finePointerQuery.matches) return;
    ptrNormX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    ptrNormY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;

    if (spotReady && compositionQuery.matches) {
      const r = canvasEl.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      if (!spotActive) {
        spotActive = true;
        if (spotRadius < 1) {
          spotCurX = x;
          spotCurY = y;
        }
      }
      spotTargetX = x;
      spotTargetY = y;
      spotTargetRadius = EA_MOTION.spotlight.radius;
    }
    ensurePointerLoop();
  }, { passive: true });

  hero.addEventListener('pointerleave', () => {
    ptrNormX = 0;
    ptrNormY = 0;
    spotActive = false;
    spotTargetRadius = 0;
    ensurePointerLoop();
  });

  let statementInView = false;

  /* Phase C.2: Animated Technical Note ("CURRENTLY BUILDING") */
  const noteItems = [
    {
      text: 'Grounded agentic workflows and LLM evaluation tooling at FlyRank AI.',
      tag: 'SMART CMS',
      detailKey: 'exp-flyrank',
      img: './assets/projects/smart-cms-dashboard.webp',
      alt: 'Smart College CMS student dashboard build snapshot'
    },
    {
      text: 'Designing structured model instructions and prompt workflows at Future Interns.',
      tag: 'PROMPT FLOW',
      detailKey: 'exp-future',
      img: './assets/projects/smart-cms-submit.webp',
      alt: 'AI-assisted structured complaint drafting workflow snapshot'
    },
    {
      text: 'Maintaining Smart College Complaint System with Flask, PostgreSQL, and Gemini AI on Render.',
      tag: 'SMART CMS LIVE',
      detailKey: 'campus',
      img: './assets/projects/smart-cms-anonymous.webp',
      alt: 'QQGPT Smart College Complaint System anonymous intake with Gemini AI suggestion on Render'
    }
  ];
  const noteMessages = noteItems.map(n => n.text);
  const noteInnerEl = document.getElementById('ea-note-inner');
  const noteTextEl = document.getElementById('ea-note-text');
  const noteCaretEl = document.getElementById('ea-note-caret');
  const noteStampEl = document.getElementById('ea-note-stamp');
  const noteInspectBtn = document.getElementById('ea-note-inspect');
  const noteTabBtns = [...document.querySelectorAll('[data-note-idx]')];
  const noteBackBtn = document.getElementById('ea-packet-back');
  const notePacketTagEl = document.getElementById('ea-packet-tag');
  const notePacketImgEl = document.getElementById('ea-packet-img');
  const noteSeqEl = document.getElementById('ea-packet-seq');

  let noteIdx = 0;
  let noteTyped = noteMessages[0].length;
  let noteStage = 'typing';
  let noteTimer = 0;

  function syncNoteView() {
    const entry = noteItems[noteIdx];
    const msg = entry.text;
    noteTabBtns.forEach((btn, i) => {
      const active = i === noteIdx;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    if (noteInspectBtn) noteInspectBtn.dataset.project = entry.detailKey;
    if (noteSeqEl) noteSeqEl.textContent = `0${noteIdx + 1}`;
    if (notePacketTagEl) notePacketTagEl.textContent = entry.tag;
    if (notePacketImgEl && notePacketImgEl.getAttribute('src') !== entry.img) {
      notePacketImgEl.src = entry.img;
      notePacketImgEl.alt = entry.alt;
    }
    if (motionQuery.matches) {
      if (noteTextEl) noteTextEl.textContent = msg;
      if (noteStampEl) noteStampEl.className = 'ea-letter-stamp is-ready';
      noteInnerEl?.classList.remove('is-sealing');
      if (noteCaretEl) noteCaretEl.style.display = 'none';
      return;
    }
    if (noteTextEl) noteTextEl.textContent = msg.slice(0, noteTyped);
    const finished = noteTyped >= msg.length;
    if (noteStampEl) {
      noteStampEl.className = 'ea-letter-stamp' + (finished ? ' is-ready' : '') + (noteStage === 'pressing' ? ' is-pressed' : '');
    }
    if (noteCaretEl) noteCaretEl.style.display = noteStage === 'typing' ? 'inline-block' : 'none';
    noteInnerEl?.classList.toggle('is-sealing', noteStage === 'sealing');
  }

  function tickNoteLoop() {
    if (noteTimer) window.clearTimeout(noteTimer);
    if (!statementInView || motionQuery.matches || document.hidden) return;
    const msg = noteMessages[noteIdx];
    let delayMs = EA_MOTION.letter.perCharacter * 1000;
    let nextFn;

    if (noteStage === 'typing' && noteTyped < msg.length) {
      const prev = msg[noteTyped - 1] || '';
      if (/[,.]/.test(prev)) delayMs += EA_MOTION.letter.pauseAfterPunctuation * 1000;
      nextFn = () => { noteTyped += 1; syncNoteView(); tickNoteLoop(); };
    } else if (noteStage === 'typing') {
      delayMs = EA_MOTION.letter.beforeSeal * 1000;
      nextFn = () => { noteStage = 'pressing'; syncNoteView(); tickNoteLoop(); };
    } else if (noteStage === 'pressing') {
      delayMs = EA_MOTION.letter.press * 1000;
      nextFn = () => { noteStage = 'sealing'; syncNoteView(); tickNoteLoop(); };
    } else {
      delayMs = EA_MOTION.letter.sealHold * 1000;
      nextFn = () => {
        noteIdx = (noteIdx + 1) % noteMessages.length;
        noteTyped = 0;
        noteStage = 'typing';
        syncNoteView();
        tickNoteLoop();
      };
    }
    noteTimer = window.setTimeout(nextFn, delayMs);
  }

  noteTabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const next = Number(btn.dataset.noteIdx);
      if (Number.isNaN(next) || next < 0 || next >= noteItems.length) return;
      if (noteTimer) window.clearTimeout(noteTimer);
      noteIdx = next;
      noteTyped = noteMessages[noteIdx].length;
      noteStage = 'typing';
      syncNoteView();
      tickNoteLoop();
    });
  });

  noteBackBtn?.addEventListener('click', () => {
    if (noteTimer) window.clearTimeout(noteTimer);
    noteStage = 'typing';
    noteTyped = noteMessages[noteIdx].length;
    syncNoteView();
    tickNoteLoop();
  });

  function startInteractiveLoops() {
    if (motionQuery.matches) {
      syncNoteView();
      return;
    }
    if (statementInView) {
      tickNoteLoop();
    }
  }

  /* Offscreen / Visibility / Reduced-Motion / Resize Lifecycle Cleanup */
  let stmtBooted = false;
  let stmtVisObs = null;
  if ('IntersectionObserver' in window) {
    stmtVisObs = new IntersectionObserver(entries => {
      const entry = entries[0];
      if (!entry) return;
      statementInView = entry.isIntersecting;
      if (statementInView && !motionQuery.matches) {
        if (!stmtBooted) {
          stmtBooted = true;
          noteTyped = 0;
          noteStage = 'typing';
          syncNoteView();
        }
        tickNoteLoop();
      } else {
        if (noteTimer) window.clearTimeout(noteTimer);
      }
    }, { threshold: 0.05 });
    if (statementEl) stmtVisObs.observe(statementEl);
  } else {
    statementInView = true;
    syncNoteView();
  }

  document.fonts?.ready.then(syncDisplayMetrics);
  addEventListener('resize', syncDisplayMetrics, { passive: true });
  addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (noteTimer) window.clearTimeout(noteTimer);
    } else if (statementInView && !motionQuery.matches) {
      tickNoteLoop();
    }
  });
  motionQuery.addEventListener?.('change', () => {
    if (motionQuery.matches) completeSplashImmediately();
    syncNoteView();
  });
  addEventListener('pagehide', () => {
    if (splashRaf) cancelAnimationFrame(splashRaf);
    if (pointerRaf) cancelAnimationFrame(pointerRaf);
    if (spotReadyTimer) window.clearTimeout(spotReadyTimer);
    if (noteTimer) window.clearTimeout(noteTimer);
    stmtVisObs?.disconnect();
    removeEventListener('resize', syncDisplayMetrics);
  });

  syncDisplayMetrics();
  runSplashSequence();
})();

/* 12. Scoped Selected Work (#work): Ruixen Coverflow Carousel + Jahed Spotlight Card */
(() => {
  const root = document.getElementById('work-coverflow');
  const stage = document.getElementById('cf-stage');
  if (!root || !stage) return;

  const cards = [...root.querySelectorAll('.cf-card')];
  if (!cards.length) return;
  const spotCards = cards.map(c => c.querySelector('.cf-spotlight-card'));
  const finePointerQuery = matchMedia('(hover: hover) and (pointer: fine)');

  const prevBtn = document.getElementById('cf-prev');
  const nextBtn = document.getElementById('cf-next');
  const syncIndexEl = document.getElementById('cf-sync-index');
  const syncTitleEl = document.getElementById('cf-sync-title');
  const syncMetaEl = document.getElementById('cf-sync-meta');
  const dockInspectBtn = document.getElementById('cf-dock-inspect');
  const dockLiveBtn = document.getElementById('cf-dock-live');
  const dockRepoBtn = document.getElementById('cf-dock-repo');
  const dotBtns = [...root.querySelectorAll('[data-cf-dot]')];

  const cardMeta = cards.map(c => ({
    title: c.querySelector('.case__name')?.textContent.trim() || 'Project',
    meta: c.querySelector('.case__tag')?.textContent.trim() || '',
    repo: c.dataset.repo || '',
    live: c.dataset.live || '',
    trigger: c.querySelector('.case__trigger')
  }));

  let activeIdx = 0;
  let targetIdx = 0;
  let curPos = 0;
  let vel = 0;
  let rafId = 0;
  let lastTs = 0;

  /* Pointer drag / momentum state */
  let ptrDown = false;
  let isDragging = false;
  let ptrId = -1;
  let startX = 0;
  let startY = 0;
  let dragStartPos = 0;
  let suppressClickUntil = 0;
  const samples = [];

  function syncDock(idx) {
    const i = clamp(Math.round(idx), 0, cards.length - 1);
    activeIdx = i;
    if (syncIndexEl) syncIndexEl.textContent = `${String(i + 1).padStart(2, '0')} / ${String(cards.length).padStart(2, '0')}`;
    if (syncTitleEl) syncTitleEl.textContent = cardMeta[i].title;
    if (syncMetaEl) syncMetaEl.textContent = cardMeta[i].meta;
    if (dockLiveBtn) {
      const live = cardMeta[i].live;
      if (isSafeHref(live)) {
        dockLiveBtn.href = live.trim();
        dockLiveBtn.hidden = false;
      } else {
        dockLiveBtn.hidden = true;
        dockLiveBtn.removeAttribute('href');
      }
    }
    if (dockRepoBtn) {
      const repo = cardMeta[i].repo;
      if (isSafeHref(repo)) {
        dockRepoBtn.href = repo.trim();
        dockRepoBtn.hidden = false;
      } else {
        dockRepoBtn.hidden = true;
        dockRepoBtn.removeAttribute('href');
      }
    }
    dotBtns.forEach((d, di) => {
      const on = di === i;
      d.classList.toggle('is-active', on);
      d.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    cards.forEach((c, ci) => {
      const isCenter = ci === i;
      c.classList.toggle('is-center', isCenter);
      const btn = cardMeta[ci]?.trigger;
      if (btn) btn.tabIndex = isCenter ? 0 : -1;
    });
  }

  function renderCoverflow() {
    const w = Math.max(300, stage.clientWidth || 1000);
    const twoCardCompact = cards.length <= 2;
    const spreadX = w < 640
      ? clamp(w * 0.56, 150, 240)
      : twoCardCompact
        ? clamp(w * 0.25, 220, 310)
        : clamp(w * 0.27, 220, 325);
    const depthZ = w < 640 ? 95 : clamp(w * 0.14, 110, 170);
    const maxRot = w < 640 ? 40 : 48;

    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      const delta = i - curPos;
      const absD = Math.abs(delta);
      const sign = delta < 0 ? -1 : 1;

      /* Reversed 3D coverflow geometry: centered at 0, opposite Y rotations on flanks */
      const tx = sign * Math.pow(absD, 0.88) * spreadX;
      const tz = -Math.min(absD, 3.2) * depthZ;
      const ry = -clamp(delta * 32, -maxRot, maxRot);
      const sc = Math.max(0.7, 1 - absD * 0.12);
      const op = absD > 2.6 ? Math.max(0, 1 - (absD - 2.6) * 1.4) : 1;
      const dim = Math.min(0.42, absD * 0.18);
      const zIdx = 30 - Math.round(absD * 5);

      card.style.transform = `perspective(1250px) translate3d(calc(-50% + ${tx.toFixed(2)}px), -50%, ${tz.toFixed(2)}px) rotateY(${ry.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
      card.style.opacity = op.toFixed(3);
      card.style.zIndex = String(zIdx);
      card.style.pointerEvents = absD < 2.4 ? 'auto' : 'none';
      spotCards[i]?.style.setProperty('--cf-dim', dim.toFixed(3));
    }
  }

  function tickCoverflow(now) {
    const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
    lastTs = now;

    if (motionQuery.matches) {
      curPos = targetIdx;
      vel = 0;
      renderCoverflow();
      rafId = 0;
      return;
    }

    if (!isDragging) {
      /* Ruixen-inspired damped spring snap */
      const force = (targetIdx - curPos) * 195 - vel * 24;
      vel += (force / 0.85) * dt;
      curPos += vel * dt;
    }

    renderCoverflow();

    const settled = !isDragging && Math.abs(targetIdx - curPos) < 0.002 && Math.abs(vel) < 0.006;
    if (!settled) {
      rafId = requestAnimationFrame(tickCoverflow);
    } else {
      curPos = targetIdx;
      vel = 0;
      renderCoverflow();
      rafId = 0;
    }
  }

  function ensureLoop() {
    if (motionQuery.matches) {
      curPos = targetIdx;
      renderCoverflow();
    } else if (!rafId) {
      lastTs = 0;
      rafId = requestAnimationFrame(tickCoverflow);
    }
  }

  function snapTo(idx) {
    targetIdx = clamp(Math.round(idx), 0, cards.length - 1);
    syncDock(targetIdx);
    ensureLoop();
  }

  /* Pointer drag + velocity-sensitive momentum flick */
  stage.addEventListener('pointerdown', e => {
    if (cards.length <= 1 || e.button !== 0 || e.target.closest('button, a')) return;
    ptrDown = true;
    isDragging = false;
    ptrId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    dragStartPos = curPos;
    vel = 0;
    samples.length = 0;
    samples.push({ x: e.clientX, t: performance.now() });
  });

  stage.addEventListener('pointermove', e => {
    if (!ptrDown || e.pointerId !== ptrId) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (!isDragging) {
      if (Math.abs(dx) > 7 && Math.abs(dx) > Math.abs(dy)) {
        isDragging = true;
        stage.classList.add('is-dragging');
        try { stage.setPointerCapture(ptrId); } catch {}
      } else if (Math.abs(dy) > 12) {
        ptrDown = false;
        return;
      } else {
        return;
      }
    }

    const dragScale = clamp((stage.clientWidth || 900) * 0.34, 175, 320);
    const now = performance.now();
    samples.push({ x: e.clientX, t: now });
    while (samples.length > 6 && now - samples[0].t > 120) samples.shift();

    curPos = clamp(dragStartPos - dx / dragScale, -0.35, cards.length - 0.65);
    syncDock(curPos);
    ensureLoop();
  });

  function endDrag(e) {
    if (!ptrDown || e.pointerId !== ptrId) return;
    const wasDragging = isDragging;
    ptrDown = false;
    isDragging = false;
    stage.classList.remove('is-dragging');
    if (wasDragging) {
      try { stage.releasePointerCapture(ptrId); } catch {}
      suppressClickUntil = performance.now() + 260;

      const now = performance.now();
      let vx = 0;
      if (samples.length >= 2) {
        const first = samples[0];
        const last = samples[samples.length - 1];
        const dtMs = Math.max(16, last.t - first.t);
        if (now - last.t < 90) vx = ((last.x - first.x) / dtMs) * 1000;
      }
      const dragScale = clamp((stage.clientWidth || 900) * 0.34, 175, 320);
      const cardsPerSec = -vx / dragScale;
      vel = clamp(cardsPerSec * 0.75, -8, 8);
      const projected = curPos + clamp(cardsPerSec * 0.22, -1.6, 1.6);
      snapTo(Math.round(clamp(projected, 0, cards.length - 1)));
    }
  }

  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  /* Side card click snaps smoothly forward into center without opening modal accidentally */
  function findCardAtPoint(clientX, clientY) {
    const ranked = cards
      .map((card, idx) => ({ card, idx, z: Number(card.style.zIndex || 0), r: card.getBoundingClientRect() }))
      .filter(item => item.r.width > 0 && clientX >= item.r.left && clientX <= item.r.right && clientY >= item.r.top && clientY <= item.r.bottom)
      .sort((a, b) => b.z - a.z);
    return ranked[0]?.idx ?? -1;
  }

  stage.addEventListener('click', e => {
    if (performance.now() < suppressClickUntil) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.target.closest('.case__trigger')) return;
    const directCard = e.target.closest('.cf-card');
    const hitIdx = directCard ? Number(directCard.dataset.cfIndex) : findCardAtPoint(e.clientX, e.clientY);
    if (hitIdx >= 0 && hitIdx !== activeIdx) {
      e.preventDefault();
      snapTo(hitIdx);
    }
  });

  /* Horizontal trackpad wheel flick without interfering with vertical scroll */
  let wheelCooldown = 0;
  stage.addEventListener('wheel', e => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 12) return;
    e.preventDefault();
    const now = performance.now();
    if (now < wheelCooldown) return;
    wheelCooldown = now + 260;
    snapTo(activeIdx + (e.deltaX > 0 ? 1 : -1));
  }, { passive: false });

  /* Synchronized buttons, dots, and keyboard controls (zero autoplay) */
  prevBtn?.addEventListener('click', () => snapTo(activeIdx - 1));
  nextBtn?.addEventListener('click', () => snapTo(activeIdx + 1));
  dotBtns.forEach(dot => {
    dot.addEventListener('click', () => snapTo(Number(dot.dataset.cfDot)));
  });
  dockInspectBtn?.addEventListener('click', () => {
    cardMeta[activeIdx]?.trigger?.click();
  });
  stage.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); snapTo(activeIdx - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); snapTo(activeIdx + 1); }
    else if (e.key === 'Home') { e.preventDefault(); snapTo(0); }
    else if (e.key === 'End') { e.preventDefault(); snapTo(cards.length - 1); }
  });

  /* Jahed Spotlight Card: per-card local coordinate + proximity illumination */
  let spRaf = 0;
  let spX = 0;
  let spY = 0;
  let spInside = false;

  function applyCardSpotlights() {
    spRaf = 0;
    spotCards.forEach(sc => {
      if (!sc) return;
      if (!spInside || motionQuery.matches || !finePointerQuery.matches) {
        sc.style.setProperty('--sp-o', '0');
        sc.style.setProperty('--sp-prox', '0');
        return;
      }
      const r = sc.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const lx = spX - r.left;
      const ly = spY - r.top;
      const insideCard = lx >= 0 && lx <= r.width && ly >= 0 && ly <= r.height;
      const cx = r.left + r.width * 0.5;
      const cy = r.top + r.height * 0.5;
      const dist = Math.hypot(spX - cx, spY - cy);
      const prox = clamp(1 - dist / 460, 0, 1);

      sc.style.setProperty('--sp-x', lx.toFixed(1) + 'px');
      sc.style.setProperty('--sp-y', ly.toFixed(1) + 'px');
      sc.style.setProperty('--sp-o', insideCard ? '1' : '0.18');
      sc.style.setProperty('--sp-prox', prox.toFixed(3));
    });
  }

  root.addEventListener('pointermove', e => {
    if (motionQuery.matches || !finePointerQuery.matches) return;
    spX = e.clientX;
    spY = e.clientY;
    spInside = true;
    if (!spRaf) spRaf = requestAnimationFrame(applyCardSpotlights);
  }, { passive: true });

  root.addEventListener('pointerleave', () => {
    spInside = false;
    if (!spRaf) spRaf = requestAnimationFrame(applyCardSpotlights);
  }, { passive: true });

  const ro = new ResizeObserver(() => renderCoverflow());
  ro.observe(stage);
  motionQuery.addEventListener?.('change', () => {
    if (motionQuery.matches) {
      curPos = targetIdx;
      renderCoverflow();
      spInside = false;
      applyCardSpotlights();
    }
  });
  addEventListener('pagehide', () => {
    if (rafId) cancelAnimationFrame(rafId);
    if (spRaf) cancelAnimationFrame(spRaf);
    ro.disconnect();
  });

  syncDock(0);
  renderCoverflow();
})();

/* 13. Shared Jahed Spotlight Card Tracker for Experience (#again) & Capabilities (#capabilities) */
(() => {
  const finePointerQuery = matchMedia('(pointer: fine)');
  const sections = [document.getElementById('again'), document.getElementById('capabilities')].filter(Boolean);
  const cards = Array.from(document.querySelectorAll('[data-spotlight-card]'));
  if (!sections.length || !cards.length) return;

  let raf = 0;
  let px = 0;
  let py = 0;
  let activeSection = null;

  function updateSpotlightCards() {
    raf = 0;
    cards.forEach(card => {
      const insideActive = activeSection && activeSection.contains(card);
      if (!insideActive || motionQuery.matches || !finePointerQuery.matches) {
        card.style.setProperty('--sp-o', '0');
        card.style.setProperty('--sp-prox', '0');
        return;
      }
      const r = card.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const lx = px - r.left;
      const ly = py - r.top;
      const insideCard = lx >= 0 && lx <= r.width && ly >= 0 && ly <= r.height;
      const cx = r.left + r.width * 0.5;
      const cy = r.top + r.height * 0.5;
      const dist = Math.hypot(px - cx, py - cy);
      const prox = clamp(1 - dist / 460, 0, 1);

      card.style.setProperty('--sp-x', lx.toFixed(1) + 'px');
      card.style.setProperty('--sp-y', ly.toFixed(1) + 'px');
      card.style.setProperty('--sp-o', insideCard ? '1' : '0.18');
      card.style.setProperty('--sp-prox', prox.toFixed(3));
    });
  }

  sections.forEach(sec => {
    sec.addEventListener('pointermove', e => {
      if (motionQuery.matches || !finePointerQuery.matches) return;
      px = e.clientX;
      py = e.clientY;
      activeSection = sec;
      if (!raf) raf = requestAnimationFrame(updateSpotlightCards);
    }, { passive: true });

    sec.addEventListener('pointerleave', () => {
      if (activeSection === sec) {
        activeSection = null;
        if (!raf) raf = requestAnimationFrame(updateSpotlightCards);
      }
    }, { passive: true });
  });

  motionQuery.addEventListener?.('change', () => {
    if (motionQuery.matches) {
      activeSection = null;
      updateSpotlightCards();
    }
  });
  addEventListener('pagehide', () => {
    if (raf) cancelAnimationFrame(raf);
  });
})();

/* 14. Cursor-Reactive SonarGrid Canvas 2D Portfolio Background */
(() => {
  const canvas = document.getElementById('sonar-grid-bg');
  const ctx = canvas?.getContext('2d', { alpha: true });
  if (!canvas || !ctx) return;

  const sonarConfig = {
    color: '#22D3EE',
    secondaryColor: '#34D399',
    spacing: 26,
    dotRadius: 1.1,
    baseOpacity: 0.16,
    speed: 260,
    amplitude: 1.8,
    ringWidth: 90,
    pingEvery: 4,
    maxRings: 6,
    seedPing: true,
    interactive: true,
    cursorReactive: true,
    cursorRadius: 140,
    cursorStrength: 0.45,
    cursorSmoothing: 0.08,
    moveInterval: 180,
    minMoveDistance: 24,
    movementRippleStrength: 0.75,
    clickRippleStrength: 1,
    maxDpr: 1.5,
  };

  const finePointerQuery = matchMedia('(pointer: fine)');
  const rootStyle = getComputedStyle(document.documentElement);
  const parseHexRgb = (hex, fallback) => {
    const m = String(hex || '').trim().match(/^#([0-9a-f]{6})$/i);
    if (!m) return fallback;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const primaryRgb = parseHexRgb(rootStyle.getPropertyValue('--accent-1') || sonarConfig.color, [34, 211, 238]);
  const secondaryRgb = parseHexRgb(rootStyle.getPropertyValue('--accent-2') || sonarConfig.secondaryColor, [52, 211, 153]);

  let vw = 0;
  let vh = 0;
  let dpr = 1;
  let rafId = 0;
  let lastTs = 0;
  let lastRingCount = -1;
  let entranceFactor = document.getElementById('ea-splash')?.hidden ? 1 : 0.28;
  let entranceDone = entranceFactor >= 1;

  const gridCache = document.createElement('canvas');
  const gridCacheCtx = gridCache.getContext('2d', { alpha: true });

  function rebuildGridCache() {
    const step = getStep();
    const cw = Math.max(1, vw);
    const ch = Math.max(1, vh + step);
    gridCache.width = Math.max(1, Math.round(cw * dpr));
    gridCache.height = Math.max(1, Math.round(ch * dpr));
    if (!gridCacheCtx) return;
    gridCacheCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    gridCacheCtx.clearRect(0, 0, cw, ch);
    gridCacheCtx.fillStyle = `rgba(${primaryRgb[0]}, ${primaryRgb[1]}, ${primaryRgb[2]}, ${sonarConfig.baseOpacity})`;
    gridCacheCtx.beginPath();
    for (let y = step * 0.5; y < ch; y += step) {
      for (let x = step * 0.5; x < cw + step; x += step) {
        gridCacheCtx.moveTo(x + sonarConfig.dotRadius, y);
        gridCacheCtx.arc(x, y, sonarConfig.dotRadius, 0, Math.PI * 2);
      }
    }
    gridCacheCtx.fill();
  }

  addEventListener('ea:entrance-done', () => {
    entranceDone = true;
    canvas.dataset.entrance = 'active';
  }, { once: true });
  canvas.dataset.entrance = entranceDone ? 'active' : 'subdued';

  let targetPtrX = -9999;
  let targetPtrY = -9999;
  let smoothPtrX = -9999;
  let smoothPtrY = -9999;
  let ptrInside = false;
  let ptrAlpha = 0;
  let lastRippleX = -9999;
  let lastRippleY = -9999;
  let lastMoveRippleAt = 0;
  let lastAmbientAt = 0;

  const rings = [];

  function getStep() {
    return vw < 768 ? 32 : sonarConfig.spacing;
  }

  function getRingLimit() {
    return vw < 768 ? 4 : sonarConfig.maxRings;
  }

  function spawnRing(clientX, clientY, strength, kind) {
    if (motionQuery.matches) return;
    const limit = getRingLimit();
    while (rings.length >= limit) rings.shift();
    const maxR = Math.hypot(vw || 1200, vh || 900) * 0.72;
    rings.push({
      x: clientX,
      worldY: clientY + (window.scrollY || 0),
      radius: 8,
      maxRadius: maxR,
      strength: clamp(strength, 0.25, 1.25),
      kind,
    });
    canvas.dataset.lastRippleKind = kind;
  }

  function syncSize() {
    const nw = window.innerWidth || document.documentElement.clientWidth || 1280;
    const nh = window.innerHeight || document.documentElement.clientHeight || 800;
    const ndpr = Math.min(window.devicePixelRatio || 1, sonarConfig.maxDpr);
    if (nw === vw && nh === vh && ndpr === dpr) return;
    vw = nw;
    vh = nh;
    dpr = ndpr;
    canvas.width = Math.max(1, Math.round(vw * dpr));
    canvas.height = Math.max(1, Math.round(vh * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rebuildGridCache();
    if (motionQuery.matches) renderStaticGrid();
  }

  function renderStaticGrid() {
    const step = getStep();
    const scrollY = window.scrollY || 0;
    const offsetY = -((scrollY % step + step) % step);
    ctx.clearRect(0, 0, vw, vh);
    ctx.drawImage(gridCache, 0, offsetY, vw, vh + step);
    if (lastRingCount !== 0) {
      lastRingCount = 0;
      canvas.dataset.rings = '0';
      canvas.dataset.litDots = '0';
    }
  }

  function renderFrame(nowMs) {
    if (motionQuery.matches) {
      renderStaticGrid();
      rafId = 0;
      return;
    }

    const dt = lastTs ? Math.min(0.05, (nowMs - lastTs) / 1000) : 0.016;
    lastTs = nowMs;
    if (entranceDone && entranceFactor < 1) {
      entranceFactor = Math.min(1, entranceFactor + dt * 1.4);
    }

    // Smooth cursor tracking & enter/exit ramp
    if (sonarConfig.cursorReactive && ptrInside && finePointerQuery.matches) {
      if (smoothPtrX < -1000) {
        smoothPtrX = targetPtrX;
        smoothPtrY = targetPtrY;
      } else {
        const k = 1 - Math.pow(1 - sonarConfig.cursorSmoothing, dt * 60);
        smoothPtrX += (targetPtrX - smoothPtrX) * k;
        smoothPtrY += (targetPtrY - smoothPtrY) * k;
      }
      ptrAlpha = Math.min(1, ptrAlpha + dt * 5.5);
    } else {
      ptrAlpha = Math.max(0, ptrAlpha - dt * 3.2);
      if (ptrAlpha === 0) {
        smoothPtrX = -9999;
        smoothPtrY = -9999;
      }
    }

    // Ambient signal propagation
    if (!document.hidden && nowMs - lastAmbientAt >= sonarConfig.pingEvery * 1000) {
      lastAmbientAt = nowMs;
      const ax = vw * (0.28 + ((nowMs * 0.00017) % 0.44));
      const ay = vh * (0.24 + ((nowMs * 0.00011) % 0.46));
      spawnRing(ax, ay, 0.55 * entranceFactor, 'ambient');
    }

    // Advance active rings
    const scrollY = window.scrollY || 0;
    for (let i = rings.length - 1; i >= 0; i--) {
      rings[i].radius += sonarConfig.speed * dt;
      if (rings[i].radius >= rings[i].maxRadius) rings.splice(i, 1);
    }

    ctx.clearRect(0, 0, vw, vh);

    const step = getStep();
    const offsetY = -((scrollY % step + step) % step);
    const halfBand = sonarConfig.ringWidth * 0.5;
    const cRadius = sonarConfig.cursorRadius;
    const cAlphaEff = ptrAlpha * entranceFactor;

    // Pass 1: Blit pre-rendered base dot grid in a single GPU call
    ctx.save();
    ctx.globalAlpha = 0.68 + 0.32 * entranceFactor;
    ctx.drawImage(gridCache, 0, offsetY, vw, vh + step);
    ctx.restore();

    // Soft cursor proximity halo
    if (cAlphaEff > 0.02) {
      const glow = ctx.createRadialGradient(smoothPtrX, smoothPtrY, 4, smoothPtrX, smoothPtrY, cRadius);
      glow.addColorStop(0, `rgba(${primaryRgb[0]}, ${primaryRgb[1]}, ${primaryRgb[2]}, ${(0.11 * cAlphaEff).toFixed(3)})`);
      glow.addColorStop(0.55, `rgba(${secondaryRgb[0]}, ${secondaryRgb[1]}, ${secondaryRgb[2]}, ${(0.045 * cAlphaEff).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(8, 9, 11, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(smoothPtrX, smoothPtrY, cRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pass 2: Evaluate ONLY grid cells within active cursor or wave bounding boxes
    const cols = Math.ceil((vw + step) / step);
    const rows = Math.ceil((vh + step) / step);
    const activeSignals = new Map();

    if (cAlphaEff > 0.01 && smoothPtrX > -500) {
      const c0 = Math.max(0, Math.floor((smoothPtrX - cRadius - step * 0.5) / step));
      const c1 = Math.min(cols - 1, Math.ceil((smoothPtrX + cRadius - step * 0.5) / step));
      const r0 = Math.max(0, Math.floor((smoothPtrY - cRadius - offsetY - step * 0.5) / step));
      const r1 = Math.min(rows - 1, Math.ceil((smoothPtrY + cRadius - offsetY - step * 0.5) / step));
      for (let r = r0; r <= r1; r++) {
        const y = offsetY + step * (r + 0.5);
        for (let c = c0; c <= c1; c++) {
          const x = step * (c + 0.5);
          const cd = Math.hypot(x - smoothPtrX, y - smoothPtrY);
          if (cd < cRadius) {
            const p = 1 - cd / cRadius;
            const sig = p * p * sonarConfig.cursorStrength * cAlphaEff * 1.45;
            if (sig > 0.03) activeSignals.set(r * cols + c, Math.min(1, sig));
          }
        }
      }
    }

    for (let ri = 0; ri < rings.length; ri++) {
      const ring = rings[ri];
      const ry = ring.worldY - scrollY;
      const outer = ring.radius + halfBand;
      const inner = Math.max(0, ring.radius - halfBand);
      if (ry + outer < 0 || ry - outer > vh || ring.x + outer < 0 || ring.x - outer > vw) continue;
      const life = clamp(1 - ring.radius / ring.maxRadius, 0, 1);
      const c0 = Math.max(0, Math.floor((ring.x - outer - step * 0.5) / step));
      const c1 = Math.min(cols - 1, Math.ceil((ring.x + outer - step * 0.5) / step));
      const r0 = Math.max(0, Math.floor((ry - outer - offsetY - step * 0.5) / step));
      const r1 = Math.min(rows - 1, Math.ceil((ry + outer - offsetY - step * 0.5) / step));
      for (let r = r0; r <= r1; r++) {
        const y = offsetY + step * (r + 0.5);
        const dy = y - ry;
        for (let c = c0; c <= c1; c++) {
          const x = step * (c + 0.5);
          const d = Math.hypot(x - ring.x, dy);
          if (d < inner || d > outer) continue;
          const delta = Math.abs(d - ring.radius);
          const wave = Math.cos((delta / halfBand) * (Math.PI * 0.5));
          const sig = wave * life * ring.strength * entranceFactor;
          if (sig > 0.03) {
            const key = r * cols + c;
            const prev = activeSignals.get(key) || 0;
            if (sig > prev) activeSignals.set(key, Math.min(1, sig));
          }
        }
      }
    }

    activeSignals.forEach((s, key) => {
      const r = Math.floor(key / cols);
      const c = key - r * cols;
      const dx = step * (c + 0.5);
      const dy = offsetY + step * (r + 0.5);
      const rad = sonarConfig.dotRadius + s * sonarConfig.amplitude;
      const op = clamp(sonarConfig.baseOpacity + s * 0.68, 0, 0.92);
      const emMix = clamp((s - 0.38) / 0.52, 0, 1);
      const rr = Math.round(primaryRgb[0] + (secondaryRgb[0] - primaryRgb[0]) * emMix);
      const gg = Math.round(primaryRgb[1] + (secondaryRgb[1] - primaryRgb[1]) * emMix);
      const bb = Math.round(primaryRgb[2] + (secondaryRgb[2] - primaryRgb[2]) * emMix);
      ctx.fillStyle = `rgba(${rr}, ${gg}, ${bb}, ${op.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(dx, dy, rad, 0, Math.PI * 2);
      ctx.fill();
    });

    // Subtle expanding signal wave echoes
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      const ry = r.worldY - scrollY;
      const life = clamp(1 - r.radius / r.maxRadius, 0, 1);
      const edgeAlpha = 0.2 * life * life * r.strength * entranceFactor;
      if (edgeAlpha <= 0.006) continue;
      ctx.strokeStyle = r.kind === 'click'
        ? `rgba(${secondaryRgb[0]}, ${secondaryRgb[1]}, ${secondaryRgb[2]}, ${edgeAlpha.toFixed(3)})`
        : `rgba(${primaryRgb[0]}, ${primaryRgb[1]}, ${primaryRgb[2]}, ${(edgeAlpha * 0.85).toFixed(3)})`;
      ctx.lineWidth = r.kind === 'click' ? 1.5 : 1;
      ctx.beginPath();
      ctx.arc(r.x, ry, r.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (lastRingCount !== rings.length) {
      lastRingCount = rings.length;
      canvas.dataset.rings = String(rings.length);
      canvas.dataset.litDots = String(activeSignals.size);
    }
    rafId = requestAnimationFrame(renderFrame);
  }

  function ensureLoop() {
    if (motionQuery.matches) {
      renderStaticGrid();
    } else if (!rafId && !document.hidden) {
      lastTs = 0;
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  const onPointerMove = e => {
    if (motionQuery.matches || !sonarConfig.cursorReactive) return;
    const now = performance.now();
    lastAmbientAt = now;
    targetPtrX = e.clientX;
    targetPtrY = e.clientY;
    ptrInside = true;

    const moved = Math.hypot(e.clientX - lastRippleX, e.clientY - lastRippleY);
    if (
      entranceDone &&
      sonarConfig.interactive &&
      now - lastMoveRippleAt >= sonarConfig.moveInterval &&
      moved >= sonarConfig.minMoveDistance
    ) {
      lastMoveRippleAt = now;
      lastRippleX = e.clientX;
      lastRippleY = e.clientY;
      spawnRing(e.clientX, e.clientY, sonarConfig.movementRippleStrength, 'move');
    }
    ensureLoop();
  };

  const onPointerLeave = () => {
    ptrInside = false;
  };

  const onPointerDown = e => {
    if (!sonarConfig.interactive || motionQuery.matches) return;
    if (e.button && e.button !== 0) return;
    const t = e.target;
    if (
      t &&
      typeof t.closest === 'function' &&
      t.closest('a, button, input, select, textarea, summary, label, dialog, #hero-model, #cf-stage, #spotlight-nav, [data-detail-card]')
    ) {
      return;
    }
    lastAmbientAt = performance.now();
    lastRippleX = e.clientX;
    lastRippleY = e.clientY;
    spawnRing(e.clientX, e.clientY, sonarConfig.clickRippleStrength, 'click');
    ensureLoop();
  };

  const onVisibilityChange = () => {
    if (document.hidden && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    } else if (!document.hidden) {
      ensureLoop();
    }
  };

  addEventListener('pointermove', onPointerMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', onPointerLeave, { passive: true });
  addEventListener('pointerdown', onPointerDown, { passive: true });
  addEventListener('resize', syncSize, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);
  motionQuery.addEventListener?.('change', () => {
    if (motionQuery.matches && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    ensureLoop();
  });

  addEventListener('pagehide', () => {
    if (rafId) cancelAnimationFrame(rafId);
    removeEventListener('pointermove', onPointerMove);
    document.documentElement.removeEventListener('pointerleave', onPointerLeave);
    removeEventListener('pointerdown', onPointerDown);
    removeEventListener('resize', syncSize);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  });

  syncSize();
  if (sonarConfig.seedPing && !motionQuery.matches) {
    lastAmbientAt = performance.now();
    spawnRing(vw * 0.48, vh * 0.42, 0.72, 'ambient');
  }
  ensureLoop();
})();

/* 15. Lightweight Smooth Wheel & Anchor Scroll Controller */
(() => {
  const finePointer = matchMedia('(pointer: fine)');
  let curY = window.scrollY || 0;
  let targetY = curY;
  let rafId = 0;
  let lastTs = 0;

  const maxScrollY = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

  function stepScroll(now) {
    const dt = lastTs ? Math.min(0.05, (now - lastTs) / 1000) : 0.016;
    lastTs = now;
    const limit = maxScrollY();
    targetY = clamp(targetY, 0, limit);
    const k = 1 - Math.exp(-12 * dt);
    curY += (targetY - curY) * k;

    if (Math.abs(targetY - curY) < 0.6) {
      curY = targetY;
      window.scrollTo(0, Math.round(curY));
      rafId = 0;
      lastTs = 0;
      return;
    }
    window.scrollTo(0, curY);
    rafId = requestAnimationFrame(stepScroll);
  }

  function scrollToTarget(y) {
    if (motionQuery.matches) {
      curY = targetY = clamp(y, 0, maxScrollY());
      window.scrollTo(0, curY);
      return;
    }
    if (!rafId) curY = window.scrollY || 0;
    targetY = clamp(y, 0, maxScrollY());
    if (!rafId) {
      lastTs = 0;
      rafId = requestAnimationFrame(stepScroll);
    }
  }

  addEventListener('wheel', e => {
    if (motionQuery.matches || !finePointer.matches || e.ctrlKey || e.metaKey) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const t = e.target;
    if (t && typeof t.closest === 'function') {
      if (t.closest('dialog[open], #menu:not([hidden])')) return;
      let node = t;
      while (node && node !== document.body && node !== document.documentElement) {
        const st = getComputedStyle(node);
        if ((st.overflowY === 'auto' || st.overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 2) {
          return;
        }
        node = node.parentElement;
      }
    }
    e.preventDefault();
    const delta = e.deltaMode === 1 ? e.deltaY * 36 : e.deltaMode === 2 ? e.deltaY * window.innerHeight * 0.85 : e.deltaY;
    if (!rafId) {
      curY = window.scrollY || 0;
      targetY = curY;
    }
    scrollToTarget(targetY + delta);
  }, { passive: false });

  const progressBar = document.getElementById('scroll-progress');
  let progressRaf = 0;
  function updateScrollProgress() {
    progressRaf = 0;
    if (!progressBar) return;
    const total = maxScrollY();
    const ratio = total > 0 ? clamp((window.scrollY || 0) / total, 0, 1) : 0;
    progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
  }
  function queueProgress() {
    if (!progressRaf) progressRaf = requestAnimationFrame(updateScrollProgress);
  }

  function scrollToSection(hash) {
    const id = hash ? hash.replace(/^#/, '') : '';
    if (!id) return;
    if (id === 'top') {
      history.pushState?.(null, '', '#top');
      scrollToTarget(0);
      return;
    }
    const target = document.getElementById(id);
    if (!target) return;
    const navEl = document.getElementById('navigation');
    const navOffset = id === 'hero' ? 0 : (navEl ? Math.ceil(navEl.getBoundingClientRect().height) + 12 : 92);
    const top = Math.max(0, target.getBoundingClientRect().top + (window.scrollY || 0) - navOffset);
    history.pushState?.(null, '', '#' + target.id);
    scrollToTarget(top);
  }

  document.addEventListener('click', e => {
    const link = e.target.closest?.('a[href^="#"]');
    if (!link) return;
    const hash = link.getAttribute('href');
    if (!hash || hash === '#') return;
    const id = hash.slice(1);
    if (id !== 'top' && !document.getElementById(id)) return;
    e.preventDefault();
    scrollToSection(hash);
  });

  addEventListener('scroll', () => {
    queueProgress();
    if (!rafId) {
      curY = targetY = window.scrollY || 0;
    }
  }, { passive: true });
  addEventListener('resize', queueProgress, { passive: true });
  updateScrollProgress();

  addEventListener('pagehide', () => {
    if (rafId) cancelAnimationFrame(rafId);
    if (progressRaf) cancelAnimationFrame(progressRaf);
    rafId = 0;
  });
})();

/* 16. Smooth FAQ Accordion & Interactive Credentials Plates */
(() => {
  /* 16a. Smooth WAAPI FAQ Accordion */
  document.querySelectorAll('#faq details.faq__item').forEach(details => {
    const summary = details.querySelector('summary');
    const panel = details.querySelector('.faq__panel');
    if (!summary || !panel) return;
    let anim = null;
    let rafId = 0;
    let closing = false;
    let expanding = false;

    const cancelActive = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (anim) {
        anim.onfinish = null;
        anim.oncancel = null;
        anim.cancel();
        anim = null;
      }
    };

    summary.addEventListener('click', e => {
      if (motionQuery.matches) return;
      e.preventDefault();
      details.style.overflow = 'hidden';
      if (closing || !details.open) {
        cancelActive();
        closing = false;
        expanding = true;
        const startH = `${details.offsetHeight}px`;
        details.open = true;
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          const endH = `${summary.offsetHeight + panel.scrollHeight}px`;
          const cur = details.animate({ height: [startH, endH] }, { duration: 280, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
          anim = cur;
          cur.onfinish = () => {
            if (anim !== cur) return;
            expanding = false;
            details.style.height = '';
            details.style.overflow = '';
            anim = null;
          };
          cur.oncancel = () => {
            if (anim !== cur) return;
            expanding = false;
            details.style.height = '';
            details.style.overflow = '';
            anim = null;
          };
        });
      } else if (expanding || details.open) {
        cancelActive();
        expanding = false;
        closing = true;
        const startH = `${details.offsetHeight}px`;
        const endH = `${summary.offsetHeight}px`;
        const cur = details.animate({ height: [startH, endH] }, { duration: 240, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
        anim = cur;
        cur.onfinish = () => {
          if (anim !== cur) return;
          details.open = false;
          closing = false;
          details.style.height = '';
          details.style.overflow = '';
          anim = null;
        };
        cur.oncancel = () => {
          if (anim !== cur) return;
          closing = false;
          details.style.height = '';
          details.style.overflow = '';
          anim = null;
        };
      }
    });
  });

  /* 16b. Interactive Credential Plate Selector (#journal) */
  const journalStories = [...document.querySelectorAll('#journal .story[data-cred-idx]')];
  const journalPlates = [...document.querySelectorAll('#journal .journal__plate')];
  function selectCredential(idx) {
    journalStories.forEach((row, i) => {
      const active = i === idx;
      row.classList.toggle('is-selected', active);
      row.querySelector('.story__toggle')?.setAttribute('aria-pressed', String(active));
    });
    journalPlates.forEach((plate, i) => {
      plate.classList.toggle('is-active-plate', i === idx);
    });
  }
  if (journalStories.length && journalPlates.length) {
    selectCredential(0);
    journalStories.forEach(row => {
      const activate = () => selectCredential(Number(row.dataset.credIdx) || 0);
      row.querySelector('.story__toggle')?.addEventListener('click', activate);
      row.addEventListener('click', e => {
        if (e.target.closest('button, a')) return;
        activate();
      });
    });
  }
})();
