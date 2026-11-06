import type { KnowledgeItem } from "./types";

export const departmentCurriculaKnowledge: KnowledgeItem[] = [
  {
    id: "kb-curriculum-cse-it",
    title: "Computer Science & Engineering (CSE / IT) Curated Question Banks",
    category: "Sessions",
    summary:
      "Ready-to-use department templates for CSE and Information Technology core engineering courses.",
    content:
      "KCT PULSE includes pre-curated department question banks for Computer Science and Engineering (CSE) and Information Technology (IT):\n" +
      "• Data Structures: Arrays, Linked Lists, Binary Trees, AVL Trees, Heaps, and Graph Traversals (BFS/DFS).\n" +
      "• Design & Analysis of Algorithms: Asymptotic notations, Greedy method, Dynamic Programming, and NP-Completeness.\n" +
      "• Operating Systems: CPU Scheduling algorithms, Deadlock detection, Paging, and Virtual Memory.\n" +
      "• Database Management Systems (DBMS): Normalization (1NF–BCNF), SQL Joins, Indexing (B+ Trees), and ACID transaction properties.\n" +
      "• Computer Networks: OSI/TCP-IP models, Subnetting, Routing protocols (OSPF/BGP), and Flow control (Sliding Window).\n\n" +
      "Faculty can clone any CSE question bank template directly from `/dashboard/sessions` under the 'Curated Templates' tab with a single click.",
    keywords: [
      "cse",
      "computer science",
      "it",
      "information technology",
      "data structures",
      "algorithms",
      "operating systems",
      "dbms",
      "computer networks",
      "sql",
      "coding questions",
      "curated templates",
    ],
    suggestedQuestions: [
      "How do I clone a department template?",
      "What CSE question banks are available?",
      "Can faculty edit cloned templates?",
    ],
    relatedTopics: ["kb-session-management", "kb-question-types"],
  },
  {
    id: "kb-curriculum-core-engineering",
    title: "Electrical, Electronics & Mechanical Engineering Question Banks",
    category: "Sessions",
    summary:
      "Department question banks for EEE, ECE, Mechanical, and Mechatronics courses.",
    content:
      "Curated department question banks are available for core engineering departments at KCT:\n" +
      "• Electrical & Electronics (EEE): KCL/KVL Circuit Analysis, AC/DC Machines, Transformers, and Power Transmission.\n" +
      "• Electronics & Communication (ECE): Semiconductor Physics, Operational Amplifiers (Op-Amps), Microcontrollers (8051/ARM), and Digital Modulation.\n" +
      "• Mechanical Engineering: Laws of Thermodynamics, Carnot Cycle, Heat Transfer, Fluid Mechanics, and Strengths of Materials.\n" +
      "• Mechatronics: Sensor Interfacing, Actuators, Programmable Logic Controllers (PLC), and Robotics Kinematics.\n\n" +
      "All question banks include multiple-choice questions with automatic distractors and Bloom's Taxonomy difficulty ratings.",
    keywords: [
      "eee",
      "ece",
      "mechanical",
      "mechatronics",
      "electronics",
      "electrical",
      "circuits",
      "thermodynamics",
      "fluid mechanics",
      "sensors",
      "core engineering",
    ],
    suggestedQuestions: [
      "Are there question banks for Mechanical engineering?",
      "Can I add custom formulas to questions?",
      "How do multiple-choice options work?",
    ],
    relatedTopics: ["kb-session-management", "kb-question-types"],
  },
  {
    id: "kb-curriculum-mathematics-science",
    title: "Engineering Mathematics, Physics & Chemistry Question Banks",
    category: "Sessions",
    summary:
      "First-year Foundation Science and Mathematics question banks for semester examinations and continuous assessment.",
    content:
      "KCT PULSE provides foundation course question banks for Science and Humanities:\n" +
      "• Engineering Mathematics I & II: Eigenvalues/Eigenvectors, Cayley-Hamilton Theorem, Partial Derivatives, Multiple Integrals, Differential Equations, and Laplace Transforms.\n" +
      "• Probability & Statistics: Random Variables, Binomial/Poisson/Normal Distributions, Hypothesis Testing (t-test/Chi-square).\n" +
      "• Engineering Physics: Lasers, Fiber Optics, Quantum Mechanics, and Superconductivity.\n" +
      "• Applied Chemistry: Water Treatment, Electrochemistry, Corrosion Science, and Polymer Nanomaterials.\n\n" +
      "Mathematics and Science questions feature LaTeX formula formatting with KaTeX for pristine mathematical symbol rendering.",
    keywords: [
      "maths",
      "mathematics",
      "calculus",
      "matrices",
      "eigenvalues",
      "differential equations",
      "probability",
      "statistics",
      "physics",
      "chemistry",
      "science",
      "latex",
      "katex",
    ],
    suggestedQuestions: [
      "Does KCT PULSE support mathematical symbols?",
      "How do I author calculus questions?",
      "Can I use LaTeX formulas in quiz options?",
    ],
    relatedTopics: ["kb-question-types", "kb-session-management"],
  },
];

