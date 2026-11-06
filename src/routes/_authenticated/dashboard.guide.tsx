import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  MonitorPlay,
  Play,
  Plus,
  QrCode,
  Sparkles,
  Upload,
  UserCheck,
  Shield,
  ShieldCheck,
  Brain,
  Layers,
  FileSpreadsheet,
  Presentation,
  Tv,
  Smartphone,
  AlertTriangle,
  Copy,
  ExternalLink,
  Printer,
  Search,
  Zap,
  HelpCircle,
  Eye,
  Sliders,
  Award,
  Globe,
  Clock,
  Laptop,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard/guide")({
  component: FacultyGuidePage,
});

const workflowSteps = [
  {
    icon: UserCheck,
    title: "1. Institutional SSO",
    badge: "Identity",
    text: "Sign in with your verified @kct.ac.in credentials. Ensure your profile displays 'Verified Institutional Account' for full faculty access.",
  },
  {
    icon: Plus,
    title: "2. Create Session",
    badge: "Workspace",
    text: "Open Sessions to initialize an active lecture workspace. Alternatively, clone ready-made department curriculum templates (CSE, IT, EEE, ECE, Mech).",
  },
  {
    icon: ClipboardList,
    title: "3. Craft Questions",
    badge: "Authoring",
    text: "Build live Multiple-Choice Polls, Graded Quizzes with instant scoring, or open-ended Word Clouds with real-time term clustering.",
  },
  {
    icon: Sparkles,
    title: "4. AI Question Studio",
    badge: "GenAI",
    text: "Upload lecture slides (PDF/Word) or paste syllabus text. Our 4-provider AI fleet (Gemini, Groq, NVIDIA NIM, Together AI) auto-tags Bloom's Taxonomy levels.",
  },
  {
    icon: QrCode,
    title: "5. Frictionless Join",
    badge: "Zero-App",
    text: "Display the high-contrast QR code or 6-character shortcode (e.g. KCT001). Students participate instantly on any smartphone with zero logins.",
  },
  {
    icon: MonitorPlay,
    title: "6. Run Live & Embed",
    badge: "Live HUD",
    text: "Drive live delivery one question at a time, switch to 'All Questions' self-paced exam mode, or embed the live widget directly inside Google Slides & PowerPoint.",
  },
  {
    icon: ShieldCheck,
    title: "7. Proctor & Heartbeat",
    badge: "Integrity",
    text: "Monitor live student connection telemetry. Automated anti-cheating logs track tab switches and window blur events with AI incident summarization.",
  },
  {
    icon: FileSpreadsheet,
    title: "8. Accreditation Dossier",
    badge: "Analytics",
    text: "Download comprehensive PDF lecture reports and Excel response matrices complete with concept mastery charts for NBA/NAAC accreditation files.",
  },
];

const questionFormats = [
  {
    title: "Live Opinion Polls",
    tag: "Concept Checking & Formative Feedback",
    color: "border-blue-500/30 bg-blue-500/5 text-blue-400",
    badge: "Formative Pulse",
    description:
      "Gauges student opinions, prior knowledge, or feedback in real time without scoring penalties. Results are displayed as dynamic bar charts or donut diagrams.",
    bestFor: "Lecture icebreakers, pacing check-ins ('Are we ready to move to Part 2?'), and controversial case-study debates.",
    tip: "Enable 'Show Live Results' to let students watch the percentage bars animate as votes stream in from the room.",
  },
  {
    title: "Graded Scored Quizzes",
    tag: "Summative Assessment & Knowledge Verification",
    color: "border-emerald-500/30 bg-emerald-500/5 text-emerald-400",
    badge: "Scored MCQ",
    description:
      "Multiple-choice questions with predetermined correct answers. Tracks correctness, award points, and produces instant accuracy analytics across the cohort.",
    bestFor: "Post-topic recall tests, mid-lecture comprehension checks, and autonomous continuous assessment marks.",
    tip: "Attach technical diagram images, code snippets, or mathematical formulas directly to question prompts.",
  },
  {
    title: "Interactive Word Clouds",
    tag: "Open-Ended Reflection & Brainstorming",
    color: "border-purple-500/30 bg-purple-500/5 text-purple-400",
    badge: "Vocabulary & Clustering",
    description:
      "Allows students to type short phrases or keywords from their mobile devices. Highly frequent terms grow dynamically larger in an animated visual cloud.",
    bestFor: "Extracting core concepts ('What is the key takeaway of Amdahl's Law?'), brainstorming project ideas, and sentiment polling.",
    tip: "Our built-in profanity and spam filters automatically scrub inappropriate submissions before they reach the projector.",
  },
];

const bloomsLevels = [
  {
    level: "L1: Remembering",
    verb: "Recall, Define, List, Identify",
    example: "What is the time complexity of binary search on a sorted array?",
    application: "Fast recall quizzes to activate student memory at the start of a lecture.",
  },
  {
    level: "L2: Understanding",
    verb: "Explain, Contrast, Summarize, Interpret",
    example: "Explain why virtual functions are necessary for runtime polymorphism in C++.",
    application: "Concept validation questions after explaining a theoretical framework.",
  },
  {
    level: "L3: Applying",
    verb: "Calculate, Implement, Solve, Demonstrate",
    example: "Given a 3-stage pipeline with specified clock delays, calculate the maximum instruction throughput.",
    application: "Numerical problems and code implementation questions during tutorial hours.",
  },
  {
    level: "L4: Analyzing",
    verb: "Distinguish, Analyze, Debug, Categorize",
    example: "Analyze the attached timing diagram to identify the bus contention hazard between Stage 2 and Stage 3.",
    application: "Diagram-based debugging questions using uploaded circuit/logic images.",
  },
  {
    level: "L5: Evaluating",
    verb: "Evaluate, Justify, Appraise, Recommend",
    example: "Which consensus algorithm (Raft vs PBFT) is optimal for an edge IoT network with 30% untrusted nodes? Justify.",
    application: "High-level architectural trade-off polls with peer instruction follow-ups.",
  },
  {
    level: "L6: Creating",
    verb: "Design, Formulate, Propose, Synthesize",
    example: "Propose an index layout for an unpartitioned BigQuery telemetry table to optimize p95 latency under $10 daily budget.",
    application: "Cap-stone discussion prompts where student word clouds surface creative technical solutions.",
  },
];

function FacultyGuidePage() {
  const [activeTab, setActiveTab] = useState("workflow");

  const handleCopyEmbedCode = () => {
    const embedHtml = `<iframe src="https://kct-classroom-flow.vercel.app/embed/YOUR_SESSION_CODE" width="100%" height="600" frameborder="0" allowfullscreen></iframe>`;
    navigator.clipboard.writeText(embedHtml);
    toast.success("Embed HTML snippet copied to clipboard! Paste into PowerPoint or Google Slides.");
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-8">
      {/* Navigation & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <Link
          to="/dashboard/profile"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Faculty Profile
        </Link>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            className="h-8 gap-1.5 text-xs border-border/70 text-muted-foreground hover:text-foreground print:hidden"
          >
            <Printer className="h-3.5 w-3.5" /> Print / Save PDF
          </Button>
          <Button
            size="sm"
            asChild
            className="h-8 gap-1.5 text-xs bg-primary text-primary-foreground font-bold shadow-sm"
          >
            <Link to="/dashboard/sessions">
              <Plus className="h-3.5 w-3.5" /> Launch Session
            </Link>
          </Button>
        </div>
      </div>

      {/* Hero Banner */}
      <section className="glass rounded-3xl border border-border/60 p-6 sm:p-8 bg-gradient-to-br from-card/80 via-card/50 to-primary/5 relative overflow-hidden">
        <div className="absolute right-0 top-0 -translate-y-8 translate-x-8 w-96 h-96 bg-primary/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="space-y-3 max-w-3xl">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-black uppercase tracking-wider text-primary flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5" /> Institutional Faculty Handbook
              </span>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400">
                KCT Autonomous Curriculum
              </span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-foreground">
              Mastering <span className="gradient-text">KCT PULSE</span>
            </h1>

            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
              The complete pedagogical reference manual for Kumaraguru College of Technology faculty.
              Learn how to run live lecture hall interactions, auto-generate Bloom's Taxonomy questions
              with our 4-provider AI fleet, embed live widgets into PowerPoint slides, and generate NAAC/NBA
              accreditation-ready learning evidence.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-2 gap-3 min-w-[280px]">
            <div className="p-3 rounded-2xl border border-border/50 bg-background/60 space-y-1">
              <div className="text-[10px] uppercase font-bold text-muted-foreground flex items-center gap-1">
                <Brain className="h-3 w-3 text-purple-400" /> AI Providers
              </div>
              <div className="text-lg font-black text-foreground">4 Active</div>
              <p className="text-[10px] text-muted-foreground">Gemini, Groq, NVIDIA, Together</p>
            </div>

            <div className="p-3 rounded-2xl border border-border/50 bg-background/60 space-y-1">
              <div className="text-[10px] uppercase font-bold text-muted-foreground flex items-center gap-1">
                <Smartphone className="h-3 w-3 text-emerald-400" /> Student Join
              </div>
              <div className="text-lg font-black text-foreground">Zero App</div>
              <p className="text-[10px] text-muted-foreground">QR code or 6-char shortcode</p>
            </div>

            <div className="p-3 rounded-2xl border border-border/50 bg-background/60 space-y-1">
              <div className="text-[10px] uppercase font-bold text-muted-foreground flex items-center gap-1">
                <Sliders className="h-3 w-3 text-blue-400" /> Question Formats
              </div>
              <div className="text-lg font-black text-foreground">3 Formats</div>
              <p className="text-[10px] text-muted-foreground">Polls, Quizzes, Word Clouds</p>
            </div>

            <div className="p-3 rounded-2xl border border-border/50 bg-background/60 space-y-1">
              <div className="text-[10px] uppercase font-bold text-muted-foreground flex items-center gap-1">
                <Award className="h-3 w-3 text-amber-400" /> Accreditation
              </div>
              <div className="text-lg font-black text-foreground">NBA / NAAC</div>
              <p className="text-[10px] text-muted-foreground">One-click PDF & Excel dossiers</p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Interactive Guide Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/40 pb-2">
          <TabsList className="bg-card/70 border border-border/50 p-1 rounded-2xl flex flex-wrap h-auto gap-1">
            <TabsTrigger value="workflow" className="text-xs font-bold gap-1.5 py-1.5 px-3">
              <MonitorPlay className="h-3.5 w-3.5" /> 8-Step Lifecycle
            </TabsTrigger>
            <TabsTrigger value="formats" className="text-xs font-bold gap-1.5 py-1.5 px-3">
              <ClipboardList className="h-3.5 w-3.5" /> Question Formats
            </TabsTrigger>
            <TabsTrigger value="ai-studio" className="text-xs font-bold gap-1.5 py-1.5 px-3">
              <Sparkles className="h-3.5 w-3.5" /> AI & Bloom's Taxonomy
            </TabsTrigger>
            <TabsTrigger value="presentation" className="text-xs font-bold gap-1.5 py-1.5 px-3">
              <Presentation className="h-3.5 w-3.5" /> Slides & Embedding
            </TabsTrigger>
            <TabsTrigger value="integrity" className="text-xs font-bold gap-1.5 py-1.5 px-3">
              <ShieldCheck className="h-3.5 w-3.5" /> Proctoring & Integrity
            </TabsTrigger>
            <TabsTrigger value="reports" className="text-xs font-bold gap-1.5 py-1.5 px-3">
              <FileSpreadsheet className="h-3.5 w-3.5" /> Reports & NBA
            </TabsTrigger>
            <TabsTrigger value="verification" className="text-xs font-bold gap-1.5 py-1.5 px-3">
              <UserCheck className="h-3.5 w-3.5" /> Account Verification
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: 8-STEP LECTURE LIFECYCLE */}
        <TabsContent value="workflow" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-black tracking-tight text-foreground">
                Standardized 8-Step Active Learning Lifecycle
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                The institutional standard sequence recommended for all 50-minute and 90-minute lecture blocks.
              </p>
            </div>
            <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30 text-xs w-fit">
              Best Practice Workflow
            </Badge>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {workflowSteps.map((step, index) => (
              <div
                key={step.title}
                className="relative rounded-2xl border border-border/60 bg-card/60 p-5 space-y-3 hover:border-primary/40 transition-all group"
              >
                <div className="flex items-center justify-between">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary/15 text-primary group-hover:scale-110 transition-transform">
                    <step.icon className="h-5 w-5" />
                  </div>
                  <span className="font-mono text-xs font-black text-muted-foreground/60 bg-muted/40 px-2 py-0.5 rounded-md">
                    STEP {String(index + 1).padStart(2, "0")}
                  </span>
                </div>

                <div>
                  <div className="text-[10px] font-black uppercase tracking-wider text-primary">
                    {step.badge}
                  </div>
                  <h3 className="text-base font-bold text-foreground mt-0.5">{step.title}</h3>
                </div>

                <p className="text-xs leading-5 text-muted-foreground">{step.text}</p>
              </div>
            ))}
          </div>

          <div className="glass rounded-2xl border border-border/60 p-5 bg-card/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Zap className="h-4 w-4 text-amber-400" /> Pacing Recommendation for 50-Minute Classes
              </h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Launch an icebreaker Poll at minute 5 to verify prior knowledge, present core concepts until minute 25, run a 3-question Bloom's recall Quiz at minute 30, and close with a reflection Word Cloud at minute 45.
              </p>
            </div>

            <Button asChild size="sm" className="whitespace-nowrap bg-primary text-primary-foreground font-bold">
              <Link to="/dashboard/sessions">Create Lecture Session</Link>
            </Button>
          </div>
        </TabsContent>

        {/* TAB 2: INTERACTIVE QUESTION FORMATS */}
        <TabsContent value="formats" className="space-y-6">
          <div>
            <h2 className="text-xl font-black tracking-tight text-foreground">
              Interactive Question Formats & Delivery Modes
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Select the optimal format for your instructional objective and desired cognitive depth.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {questionFormats.map((q) => (
              <div
                key={q.title}
                className={cn("rounded-2xl border p-5 space-y-4 bg-card/50", q.color)}
              >
                <div className="flex items-center justify-between">
                  <Badge variant="outline" className="text-[10px] font-bold">
                    {q.badge}
                  </Badge>
                </div>

                <div>
                  <h3 className="text-lg font-black text-foreground">{q.title}</h3>
                  <div className="text-[11px] font-mono text-muted-foreground mt-0.5">{q.tag}</div>
                </div>

                <p className="text-xs leading-relaxed text-muted-foreground">{q.description}</p>

                <div className="pt-2 border-t border-border/30 space-y-2 text-xs">
                  <div>
                    <span className="font-bold text-foreground">Ideal For: </span>
                    <span className="text-muted-foreground">{q.bestFor}</span>
                  </div>
                  <div>
                    <span className="font-bold text-primary">Pro Tip: </span>
                    <span className="text-muted-foreground">{q.tip}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Delivery Modes Comparison */}
          <div className="glass rounded-2xl border border-border/60 p-6 space-y-4">
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <Sliders className="h-4 w-4 text-primary" /> Delivery Modes: Step-by-Step vs Microsoft Forms Style
            </h3>

            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl border border-border/50 bg-card/40 space-y-2">
                <div className="font-bold text-primary text-sm flex items-center gap-1.5">
                  <Play className="h-3.5 w-3.5" /> Paced / Step-by-Step Delivery
                </div>
                <p className="text-muted-foreground leading-relaxed">
                  The faculty member retains full control over the projector and student screens. Students only see and answer the currently activated question. Perfect for interactive lectures and peer instruction.
                </p>
                <div className="text-[11px] text-emerald-400 font-mono">
                  ✓ Controls classroom attention & discussion
                </div>
              </div>

              <div className="p-4 rounded-xl border border-border/50 bg-card/40 space-y-2">
                <div className="font-bold text-primary text-sm flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5" /> 'All Questions' Self-Paced Exam Mode
                </div>
                <p className="text-muted-foreground leading-relaxed">
                  Students see all questions in a unified scrollable form (similar to Microsoft Forms or Google Forms), answering at their own pace with an overall timer. Ideal for continuous assessment tests and unit revisions.
                </p>
                <div className="text-[11px] text-emerald-400 font-mono">
                  ✓ High-throughput testing with individualized timing
                </div>
              </div>
            </div>
          </div>
        </TabsContent>

        {/* TAB 3: AI QUESTION STUDIO & BLOOM'S TAXONOMY */}
        <TabsContent value="ai-studio" className="space-y-6">
          <div>
            <h2 className="text-xl font-black tracking-tight text-foreground">
              AI Question Studio & Autonomous Bloom's Taxonomy Alignment
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Generate curriculum-aligned question banks in seconds from your course documents.
            </p>
          </div>

          {/* Multi-provider engine card */}
          <div className="glass rounded-2xl border border-border/60 p-6 bg-gradient-to-r from-card/80 to-purple-500/5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-purple-400" />
                  <h3 className="text-base font-bold text-foreground">
                    4-Provider High-Availability AI Engine
                  </h3>
                </div>
                <p className="text-xs text-muted-foreground max-w-2xl leading-relaxed">
                  KCT PULSE executes an automatic zero-latency failover pipeline across 4 enterprise AI models:
                  Google Gemini, Groq Llama, NVIDIA NIM (Nemotron 30B), and Together AI. If a model encounters a rate limit, the request instantly resolves on the next provider.
                </p>
              </div>

              <Badge variant="outline" className="bg-purple-500/10 text-purple-300 border-purple-500/30 text-xs w-fit">
                Automatic Failover Active
              </Badge>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
              <div className="p-3 rounded-xl border border-border/40 bg-card/40 space-y-1">
                <span className="font-bold text-blue-400">Google Gemini</span>
                <p className="text-[11px] text-muted-foreground">Long-document syllabus analysis & multi-topic extraction</p>
              </div>
              <div className="p-3 rounded-xl border border-border/40 bg-card/40 space-y-1">
                <span className="font-bold text-amber-400">Groq Llama 3</span>
                <p className="text-[11px] text-muted-foreground">Ultra-fast sub-second question generation and validation</p>
              </div>
              <div className="p-3 rounded-xl border border-border/40 bg-card/40 space-y-1">
                <span className="font-bold text-emerald-400">NVIDIA NIM</span>
                <p className="text-[11px] text-muted-foreground">Deep reasoning & complex engineering problem synthesis</p>
              </div>
              <div className="p-3 rounded-xl border border-border/40 bg-card/40 space-y-1">
                <span className="font-bold text-rose-400">Together AI</span>
                <p className="text-[11px] text-muted-foreground">High-throughput token fallback pool for large cohorts</p>
              </div>
            </div>
          </div>

          {/* Bloom's Taxonomy Guide */}
          <div className="glass rounded-2xl border border-border/60 p-6 space-y-4">
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <Award className="h-4 w-4 text-primary" /> Bloom's Taxonomy Cognitive Hierarchy (L1 to L6)
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              When authoring or generating questions, KCT PULSE encourages tagging each item with its cognitive depth. This data automatically populates your NBA outcome-based education (OBE) course attainment reports.
            </p>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 pt-2">
              {bloomsLevels.map((b) => (
                <div key={b.level} className="p-4 rounded-xl border border-border/50 bg-card/50 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-primary">{b.level}</span>
                  </div>
                  <div className="font-mono text-[10px] text-muted-foreground/80">Action Verbs: {b.verb}</div>
                  <div className="p-2.5 rounded-lg bg-background/50 border border-border/40 italic text-muted-foreground text-[11px]">
                    "{b.example}"
                  </div>
                  <p className="text-[11px] text-muted-foreground">{b.application}</p>
                </div>
              ))}
            </div>
          </div>
        </TabsContent>

        {/* TAB 4: SLIDES & EMBEDDING */}
        <TabsContent value="presentation" className="space-y-6">
          <div>
            <h2 className="text-xl font-black tracking-tight text-foreground">
              Presentation Software & Lecture Hall Projection
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Run interactive sessions directly inside Google Slides, Microsoft PowerPoint, Canva, or full-screen projectors.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="glass rounded-2xl border border-border/60 p-6 space-y-4">
              <div className="flex items-center gap-2 text-primary font-bold text-base">
                <Presentation className="h-5 w-5" /> Embedding into Google Slides & PowerPoint
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                Every session provides a dedicated iframe widget at <code className="text-primary font-mono">/embed/:sessionId</code>.
                You can embed this URL inside presentation decks using the Web Viewer add-in (PowerPoint) or HTML iframe embed extensions (Google Slides).
              </p>

              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase text-muted-foreground">Generic Iframe Embed Code</div>
                <div className="p-3 rounded-xl bg-black/80 border border-border/60 font-mono text-[11px] text-slate-300 break-all relative group">
                  <code>&lt;iframe src="https://kct-classroom-flow.vercel.app/embed/YOUR_SESSION_CODE" width="100%" height="600" frameborder="0" allowfullscreen&gt;&lt;/iframe&gt;</code>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={handleCopyEmbedCode}
                    className="absolute right-2 top-2 h-7 px-2 text-xs text-primary hover:bg-primary/10"
                  >
                    <Copy className="h-3 w-3" /> Copy
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-muted-foreground pt-2">
                <div className="font-bold text-foreground">Step-by-Step for Microsoft PowerPoint:</div>
                <ol className="list-decimal list-inside space-y-1 pl-1">
                  <li>In PowerPoint, click <strong>Insert &gt; Get Add-ins</strong>.</li>
                  <li>Search for <strong>Web Viewer</strong> and add it.</li>
                  <li>Paste your session embed link (HTTPS) into the URL field.</li>
                  <li>Switch PowerPoint to Slide Show mode; the live poll appears seamlessly on screen!</li>
                </ol>
              </div>
            </div>

            <div className="glass rounded-2xl border border-border/60 p-6 space-y-4">
              <div className="flex items-center gap-2 text-emerald-400 font-bold text-base">
                <Tv className="h-5 w-5" /> Dual-Screen Lecture Hall Projector Mode
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                In classrooms equipped with a podium monitor and a classroom projector, KCT PULSE supports multi-screen separation:
              </p>

              <div className="space-y-3 text-xs">
                <div className="p-3.5 rounded-xl border border-border/40 bg-card/40 space-y-1">
                  <div className="font-bold text-foreground flex items-center gap-1.5">
                    <Laptop className="h-3.5 w-3.5 text-primary" /> Podium Screen (Faculty Controls)
                  </div>
                  <p className="text-muted-foreground text-[11px]">
                    Keep your faculty dashboard visible on your personal laptop. Advance questions, reveal correct answers, and inspect student response lists without exposing them to the room.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl border border-border/40 bg-card/40 space-y-1">
                  <div className="font-bold text-foreground flex items-center gap-1.5">
                    <Tv className="h-3.5 w-3.5 text-emerald-400" /> Wall Projector (Student View)
                  </div>
                  <p className="text-muted-foreground text-[11px]">
                    Drag the Session Presentation window to the second monitor (Projector). Click the <strong>Fullscreen</strong> icon to expand. It shows only questions, the QR code, and aggregated dynamic graphs.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </TabsContent>

        {/* TAB 5: PROCTORING & INTEGRITY */}
        <TabsContent value="integrity" className="space-y-6">
          <div>
            <h2 className="text-xl font-black tracking-tight text-foreground">
              Exam Proctoring Shield & Academic Integrity Telemetry
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Continuous proctoring sensors detect and log student distractions and cheating attempts.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <div className="glass rounded-2xl border border-border/60 p-5 space-y-3 bg-card/50">
              <div className="flex items-center gap-2 font-bold text-foreground">
                <Eye className="h-4 w-4 text-rose-400" /> Tab-Switch & Blur Detection
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                The student client monitors browser visibility state. When a student switches tabs, opens Google, or minimizes the exam window, an infraction timestamp is immediately transmitted to the proctoring stream.
              </p>
              <div className="text-[11px] font-mono text-rose-400">
                Sensor: Page Visibility API + Window Focus
              </div>
            </div>

            <div className="glass rounded-2xl border border-border/60 p-5 space-y-3 bg-card/50">
              <div className="flex items-center gap-2 font-bold text-foreground">
                <Clock className="h-4 w-4 text-amber-400" /> Heartbeat & Network Telemetry
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Student devices send a lightweight cryptographic ping every 10 seconds. If a student drops offline or throttles their connection, the system marks the incident as 'Network Drop' rather than 'Tab Infraction'.
              </p>
              <div className="text-[11px] font-mono text-amber-400">
                Interval: 10s Adaptive Telemetry Ping
              </div>
            </div>

            <div className="glass rounded-2xl border border-border/60 p-5 space-y-3 bg-card/50">
              <div className="flex items-center gap-2 font-bold text-foreground">
                <Brain className="h-4 w-4 text-purple-400" /> AI Incident Summarization
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                After an exam, our AI engine digests all student telemetry logs into an executive summary. It flags suspicious anomalies while clearing false positives caused by brief college Wi-Fi handshakes.
              </p>
              <div className="text-[11px] font-mono text-purple-400">
                Model: Enterprise Multi-Turn Evaluator
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-rose-500/20 bg-rose-500/5 text-xs text-muted-foreground flex items-center justify-between gap-4">
            <span className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-rose-400" />
              Proctoring logs are confidential and accessible only to the session creator and verified administrators via the Reports page.
            </span>
            <Button asChild size="sm" variant="outline" className="border-rose-500/30 text-rose-400 hover:bg-rose-500/10">
              <Link to="/dashboard/reports">View Session Reports</Link>
            </Button>
          </div>
        </TabsContent>

        {/* TAB 6: REPORTS & ACCREDITATION */}
        <TabsContent value="reports" className="space-y-6">
          <div>
            <h2 className="text-xl font-black tracking-tight text-foreground">
              Learning Analytics & NBA/NAAC Accreditation Evidence
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Turn classroom participation into verifiable assessment documentation with one click.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="glass rounded-2xl border border-border/60 p-6 space-y-4">
              <div className="flex items-center gap-2 font-bold text-foreground text-base">
                <FileText className="h-5 w-5 text-primary" /> Multi-Page PDF Lecture Dossier
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                A formatted academic report suitable for printing or submitting as direct course file documentation for NBA criteria 2 & 3:
              </p>

              <ul className="space-y-2 text-xs text-muted-foreground">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Executive Summary:</strong> Total enrolled students, overall comprehension percentage, and active response rate.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Question-by-Question Breakdown:</strong> Choice distribution histograms, correct answer rates, and identified misconceptions.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Bloom's Taxonomy Attainment:</strong> Percentage mastery achieved by the cohort across L1 (Recall) through L6 (Create).</span>
                </li>
              </ul>

              <Button asChild size="sm" className="w-full bg-primary text-primary-foreground font-bold">
                <Link to="/dashboard/reports">
                  <Download className="h-3.5 w-3.5 mr-1" /> Open Reports Center
                </Link>
              </Button>
            </div>

            <div className="glass rounded-2xl border border-border/60 p-6 space-y-4">
              <div className="flex items-center gap-2 font-bold text-foreground text-base">
                <FileSpreadsheet className="h-5 w-5 text-emerald-400" /> Excel & CSV Master Response Matrix
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                Raw submission data exported in tabular format for import into learning management systems (Google Classroom, Canvas, or Moodle):
              </p>

              <ul className="space-y-2 text-xs text-muted-foreground">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Student Attendance Log:</strong> Exact join timestamp, device fingerprint, and participation duration.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Itemized Scores:</strong> Marks per question, submission speed (latency in seconds), and total quiz points.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Word Cloud Submissions:</strong> Complete raw text entries submitted by each student for qualitative analysis.</span>
                </li>
              </ul>

              <div className="p-3 rounded-xl bg-background/50 border border-border/40 text-[11px] font-mono text-muted-foreground">
                Format: UTF-8 CSV / Excel (.xlsx) compatible with Anna University marks portals.
              </div>
            </div>
          </div>
        </TabsContent>

        {/* TAB 7: ACCOUNT VERIFICATION */}
        <TabsContent value="verification" className="space-y-6">
          <div>
            <h2 className="text-xl font-black tracking-tight text-foreground">
              Institutional Account Verification & Security Standards
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              How institutional accounts are authenticated, verified, and protected across Kumaraguru College of Technology.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="glass rounded-2xl border border-border/60 p-6 space-y-4">
              <div className="flex items-center gap-2 font-bold text-foreground text-base">
                <UserCheck className="h-5 w-5 text-emerald-400" /> Verifying Your Institutional Profile
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                To create live sessions, author quizzes, and download lecture dossiers, faculty accounts must be verified with an institutional <code className="text-primary font-mono">@kct.ac.in</code> email domain.
              </p>

              <div className="space-y-2 text-xs">
                <div className="p-3.5 rounded-xl border border-border/40 bg-card/40 space-y-1">
                  <div className="font-bold text-foreground">Method 1: Email Link Verification</div>
                  <p className="text-muted-foreground text-[11px]">
                    Visit your Profile page (<Link to="/dashboard/profile" className="text-primary underline">/dashboard/profile</Link>) and click <strong>Send Verification Email</strong>. Check your KCT inbox and click the activation link.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl border border-border/40 bg-card/40 space-y-1">
                  <div className="font-bold text-foreground">Method 2: Administrator Instant Approval</div>
                  <p className="text-muted-foreground text-[11px]">
                    Institutional administrators can instantly verify faculty members directly from the Developer Portal Activity Console (<code className="text-primary font-mono">/dashboard/developer</code>). Verification reflects immediately across all your browser tabs.
                  </p>
                </div>
              </div>

              <Button asChild size="sm" variant="outline" className="w-full border-border/70">
                <Link to="/dashboard/profile">Check My Verification Status</Link>
              </Button>
            </div>

            <div className="glass rounded-2xl border border-border/60 p-6 space-y-4">
              <div className="flex items-center gap-2 font-bold text-foreground text-base">
                <ShieldCheck className="h-5 w-5 text-primary" /> Multi-Layer Campus Shield Protection
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                KCT PULSE is fortified with institutional enterprise safeguards:
              </p>

              <ul className="space-y-2.5 text-xs text-muted-foreground">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Edge WAF Protection:</strong> Traffic is inspected at edge proxies to block SQL injections, DDoS attacks, and automated brute-force attempts.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Zero Student Exposure:</strong> Students join sessions using disposable guest tokens. Student personal passwords or Google accounts are never stored on device.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Automated Inactivity Protection:</strong> Developer and administrative consoles auto-lock after 30 minutes of inactivity to protect podium computers.</span>
                </li>
              </ul>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* Helpful Lecture Hall Pro Tips */}
      <section className="glass rounded-3xl border border-border/60 p-6 sm:p-8 bg-card/40 space-y-4">
        <div className="flex items-center gap-2 text-primary font-bold text-base">
          <HelpCircle className="h-5 w-5" /> Lecture Hall Best Practices & FAQ
        </div>

        <div className="grid sm:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-xl border border-border/40 bg-background/50 space-y-1.5">
            <div className="font-bold text-foreground">Campus Wi-Fi Resilience</div>
            <p className="text-muted-foreground leading-relaxed">
              KCT PULSE is engineered for high-concurrency campus networks (KCT-Wi-Fi and eduroam). If a student experiences a momentary Wi-Fi drop, their pending responses are cached on their phone and sync as soon as signal returns.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-border/40 bg-background/50 space-y-1.5">
            <div className="font-bold text-foreground">Projector Shortcut (F11 / Alt+Enter)</div>
            <p className="text-muted-foreground leading-relaxed">
              When presenting, press <kbd className="font-mono bg-muted px-1 rounded">F11</kbd> to enter full-screen mode on Chrome or Edge. This hides browser tabs and address bars, giving students a distraction-free view of the live polls.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-border/40 bg-background/50 space-y-1.5">
            <div className="font-bold text-foreground">Ending the Session</div>
            <p className="text-muted-foreground leading-relaxed">
              Always click <strong>End Session</strong> when lecture concludes. This closes the socket, stops new student submissions, and triggers the final accreditation report compilation.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
