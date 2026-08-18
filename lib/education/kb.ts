/**
 * Education Intelligence — knowledge base.
 *
 * Curated, trust-labelled reference knowledge for career guidance, skills,
 * education resources, scholarships, and schemes. Nothing here is fabricated;
 * entries are general, well-known guidance. Scholarships/schemes always
 * defer to official portals for eligibility.
 */
import type {
  CareerInfo,
  SkillInfo,
  EducationResource,
  ScholarshipInfo,
  LearningRoadmap,
} from "./types";

/** Career fields with guidance. */
export const CAREERS: CareerInfo[] = [
  {
    name: "Software / AI Engineering",
    description:
      "Designs and builds software, applications, and intelligent systems. High demand in India's technology sector and global software industry.",
    skills: ["programming (Python/Java/JavaScript)", "data structures & algorithms", "AI/ML fundamentals", "problem-solving", "version control (Git)"],
    educationPath: "B.E./B.Tech in CSE/IT or equivalent; or diploma + upskilling; NPTEL and free resources help.",
    outlook: "Strong and growing demand; skills matter more than degrees for many roles.",
  },
  {
    name: "Healthcare / Nursing",
    description:
      "Doctors, nurses, and allied health professionals provide care across India's growing health system.",
    skills: ["clinical knowledge", "communication", "empathy", "attention to detail"],
    educationPath: "MBBS/BDS/B.Sc Nursing; allied health diplomas; NEET for medical entrance.",
    outlook: "High demand, especially in underserved areas and public health.",
  },
  {
    name: "Agriculture & Agritech",
    description:
      "Farming, agribusiness, and agritech roles using data and technology to improve productivity.",
    skills: ["crop science", "agronomy", "data analysis", "business sense"],
    educationPath: "B.Sc Agriculture; agritech short courses; Krishi Vigyan Kendra training.",
    outlook: "Growing interest with government focus on agri-tech and farmer welfare.",
  },
  {
    name: "Engineering (Civil/Mechanical/Electrical)",
    description:
      "Traditional engineering fields remain foundational for infrastructure, manufacturing, and energy.",
    skills: ["maths & physics", "design tools (CAD)", "project management", "site/plant knowledge"],
    educationPath: "B.E./B.Tech; diploma routes; GATE for postgraduate.",
    outlook: "Steady demand tied to infrastructure and manufacturing growth.",
  },
  {
    name: "Teaching / Education",
    description:
      "Teachers and educators shape learning from school to higher and vocational education.",
    skills: ["subject mastery", "communication", "classroom management", "patience"],
    educationPath: "B.Ed after graduation; CTET/state TET qualification.",
    outlook: "Consistent demand; NEP 2020 expands teacher pathways.",
  },
  {
    name: "Public Service / Government",
    description:
      "Civil services, administrative, and public-sector roles (UPSC, state PSC, banking, railways).",
    skills: ["general awareness", "reasoning & aptitude", "writing", "governance knowledge"],
    educationPath: "Any bachelor's degree; UPSC/state PSC exams; SSC/banking exams.",
    outlook: "Competitive but highly valued; structured exam preparation is key.",
  },
];

/** Skills grouped by category. */
export const SKILLS: SkillInfo[] = [
  {
    name: "Digital Literacy",
    category: "foundational",
    description: "Using computers, the internet, email, and common software safely and productively.",
    resources: ["Digital India", "Diksha portal", "Common Service Centres (CSC)"],
  },
  {
    name: "Coding & Programming",
    category: "technical",
    description: "Writing code to build software, websites, and automate tasks.",
    resources: ["NPTEL", "SWAYAM", "freeCodeCamp", "Coursera", "Khan Academy"],
  },
  {
    name: "Data Analysis",
    category: "technical",
    description: "Collecting, cleaning, and analysing data to make decisions.",
    resources: ["SWAYAM", "NPTEL", "Google Data Analytics", "Coursera"],
  },
  {
    name: "Communication & English",
    category: "professional",
    description: "Clear speaking, writing, and professional communication.",
    resources: ["Duolingo", "British Council", "local spoken-English courses"],
  },
  {
    name: "Financial Literacy",
    category: "professional",
    description: "Budgeting, banking, saving, and understanding UPI and insurance.",
    resources: ["RBI financial literacy", "National Centre for Financial Education"],
  },
  {
    name: "Entrepreneurship",
    category: "professional",
    description: "Starting and running a small business or startup.",
    resources: ["Startup India", "Atal Innovation Mission", "MSME training"],
  },
];
/** Education resources / platforms. */
export const EDUCATION_RESOURCES: EducationResource[] = [
  {
    title: "SWAYAM",
    type: "platform",
    description: "Free online courses (MOOCs) from Indian universities and institutions.",
    provider: "Government of India",
    url: "https://swayam.gov.in",
  },
  {
    title: "NPTEL",
    type: "platform",
    description: "Free video courses in engineering, science, and management.",
    provider: "IITs / IISc",
    url: "https://nptel.ac.in",
  },
  {
    title: "DIKSHA",
    type: "portal",
    description: "National digital education platform for teachers and students.",
    provider: "Ministry of Education",
    url: "https://diksha.gov.in",
  },
  {
    title: "National Digital Library",
    type: "portal",
    description: "Digital library of academic resources across subjects.",
    provider: "Ministry of Education",
    url: "https://ndl.iitkgp.ac.in",
  },
  {
    title: "Skill India / PMKVY",
    type: "programme",
    description: "Short-term skill training and certification across sectors.",
    provider: "Ministry of Skill Development",
    url: "https://www.pmkvyofficial.org",
  },
];

/** Scholarships and education schemes. */
export const SCHOLARSHIPS: ScholarshipInfo[] = [
  {
    name: "National Scholarship Portal (NSP)",
    summary:
      "Central gateway for over 50 centrally and state-sponsored scholarships for school, college, and post-matric students.",
    eligibility:
      "Varies by scheme (merit, income, category). Apply through the National Scholarship Portal.",
    source: "National Scholarship Portal",
  },
  {
    name: "Central Sector Scheme of Scholarship (CSSS)",
    summary:
      "Merit-based scholarship for college students, supporting higher education.",
    eligibility:
      "Top-scoring students after Class 12 with family income limits; check current criteria on NSP.",
    source: "Ministry of Education",
  },
  {
    name: "PM Scholarship Scheme for Children of Ex-Servicemen",
    summary:
      "Scholarships for children of ex-servicemen pursuing professional courses.",
    eligibility:
      "Children of ex-servicemen meeting income and course criteria.",
    source: "Government of India",
  },
  {
    name: "Pradhan Mantri Kaushal Vikas Yojana (PMKVY)",
    summary:
      "Free skill-training programme with certification to improve employability.",
    eligibility:
      "Indian youth meeting age and category criteria; enroll through recognized training centres.",
    source: "Ministry of Skill Development",
  },
  {
    name: "Saksham / Merit-cum-Means Scholarship",
    summary:
      "Means-based scholarship for minority community students pursuing professional/technical courses.",
    eligibility:
      "Students from notified minority communities with income limits.",
    source: "Ministry of Minority Affairs",
  },
];
/** Simple learning roadmaps keyed to a goal keyword. */
export const ROADMAPS: LearningRoadmap[] = [
  {
    goal: "AI / Software Engineering",
    steps: [
      { step: "Learn the basics", detail: "Start with programming (Python) and logic building via SWAYAM/NPTEL or free courses." },
      { step: "Build foundation", detail: "Study data structures, algorithms, and databases; practice daily on coding platforms." },
      { step: "Pick a specialisation", detail: "Choose web development, AI/ML, data, or mobile; take focused courses." },
      { step: "Build projects", detail: "Create 2-3 portfolio projects to demonstrate real skills." },
      { step: "Get certified & apply", detail: "Earn recognised certifications and apply for internships/jobs or higher study." },
    ],
  },
  {
    goal: "Civil Services (UPSC)",
    steps: [
      { step: "Understand the exam", detail: "Learn the UPSC pattern (Prelims, Mains, Interview) and syllabus." },
      { step: "Build fundamentals", detail: "Study NCERTs for history, geography, polity, economy, and environment." },
      { step: "Current affairs", detail: "Follow reliable daily news and monthly magazines regularly." },
      { step: "Answer writing", detail: "Practise Mains answer writing and prelims mock tests under timing." },
      { step: "Revisions & test series", detail: "Do repeated revisions and test series; appear for prelims." },
    ],
  },
  {
    goal: "Agriculture / Agritech",
    steps: [
      { step: "Core knowledge", detail: "Learn crop science, soil, irrigation, and market basics (B.Sc Agriculture or KVK training)." },
      { step: "Add digital skills", detail: "Learn data analysis and farm-tech tools for modern agri practices." },
      { step: "Hands-on", detail: "Get practical farm experience via KVKs, internships, or family farms." },
      { step: "Entrepreneurship or employment", detail: "Explore agribusiness, agritech startups, or jobs in the agriculture sector." },
    ],
  },
];

/** Detect career/skill keywords and return matching entries. */
export function getCareers(query: string): CareerInfo[] {
  const lower = query.toLowerCase();
  const matched = CAREERS.filter((c) =>
    lower.includes(c.name.toLowerCase().split(" / ")[0].split(" (")[0])
  );
  if (matched.length > 0) return matched;
  if (/(career|job|engineering|what should i become|path)/.test(lower)) {
    return CAREERS.slice(0, 3);
  }
  return [];
}

/** Returns skill recommendations relevant to the query. */
export function getSkills(query: string): SkillInfo[] {
  const lower = query.toLowerCase();
  const matched = SKILLS.filter((s) => lower.includes(s.name.toLowerCase()));
  if (matched.length > 0) return matched;
  if (/(skill|learn|upskill|training)/.test(lower)) {
    return SKILLS.slice(0, 4);
  }
  return [];
}

/** Returns education resources relevant to the query. */
export function getResources(query: string): EducationResource[] {
  const lower = query.toLowerCase();
  if (/(course|learn|online|platform|resource|study|swayam|nptel)/.test(lower)) {
    return EDUCATION_RESOURCES;
  }
  const matched = EDUCATION_RESOURCES.filter((r) =>
    lower.includes(r.title.toLowerCase())
  );
  return matched;
}

/** Returns scholarships/schemes relevant to the query. */
export function getScholarships(query: string): ScholarshipInfo[] {
  const lower = query.toLowerCase();
  if (/(scholarship|scheme|financial aid|stipend|fellowship)/.test(lower)) {
    return SCHOLARSHIPS;
  }
  const matched = SCHOLARSHIPS.filter((s) =>
    lower.includes(s.name.toLowerCase().split(" (")[0])
  );
  return matched;
}

/** Returns a learning roadmap matching the query, if any. */
export function getRoadmap(query: string): LearningRoadmap | undefined {
  const lower = query.toLowerCase();
  const match = ROADMAPS.find((r) =>
    r.goal
      .toLowerCase()
      .split(" / ")
      .some((kw) => lower.includes(kw.toLowerCase()))
  );
  return match;
}