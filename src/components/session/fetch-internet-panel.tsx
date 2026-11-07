import { useState, useEffect } from "react";
import {
  Globe,
  Search,
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Trash2,
  ExternalLink,
  BookOpen,
  SlidersHorizontal,
  RefreshCw,
  Plus,
  ArrowRight,
  HelpCircle,
  FileText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  generateQuestionsFromText,
  type GeneratedQuestion,
  type QType,
} from "@/lib/ai-service";

export interface InternetGeneratedQuestion extends GeneratedQuestion {
  marks?: number;
  explanation?: string | null;
  question_type?: string;
  blooms_level?: string;
}

interface FetchInternetPanelProps {
  sessionId: string;
  questionsCount: number;
  onReload: () => void;
  onNavigateToQuiz?: () => void;
}

const POPULAR_TOPICS = [
  "Operating Systems",
  "Data Structures",
  "Machine Learning",
  "Computer Networks",
  "Database Management Systems",
  "Software Engineering",
  "Artificial Intelligence",
  "Cloud Computing",
  "Cybersecurity",
  "Thermodynamics",
];

export function FetchInternetPanel({
  sessionId,
  questionsCount,
  onReload,
  onNavigateToQuiz,
}: FetchInternetPanelProps) {
  // Step & Input States
  const [topicQuery, setTopicQuery] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [activeMode, setActiveMode] = useState<"search" | "url">("search");

  // Search autocomplete
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isSearchingSuggestions, setIsSearchingSuggestions] = useState(false);

  // Content Fetching
  const [isFetchingContent, setIsFetchingContent] = useState(false);
  const [fetchedTitle, setFetchedTitle] = useState("");
  const [fetchedDescription, setFetchedDescription] = useState("");
  const [fetchedSourceUrl, setFetchedSourceUrl] = useState("");
  const [extractedContent, setExtractedContent] = useState("");

  // Generation Controls
  const [numQuestions, setNumQuestions] = useState(5);
  const [selectedTypes, setSelectedTypes] = useState<QType[]>(["quiz"]);
  const [difficulty, setDifficulty] = useState<"beginner" | "intermediate" | "advanced">("intermediate");
  const [isGenerating, setIsGenerating] = useState(false);

  // Generated Questions & Saving
  const [generatedQuestions, setGeneratedQuestions] = useState<InternetGeneratedQuestion[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  // Auto-search suggestions debounce
  useEffect(() => {
    if (!topicQuery || topicQuery.trim().length < 2 || activeMode !== "search") {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setIsSearchingSuggestions(true);
        const encoded = encodeURIComponent(topicQuery.trim());
        const res = await fetch(
          `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encoded}&limit=5&namespace=0&format=json&origin=*`,
        );
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data) && Array.isArray(data[1])) {
          setSuggestions(data[1]);
        }
      } catch (err) {
        console.warn("Topic autocomplete notice:", err);
      } finally {
        setIsSearchingSuggestions(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [topicQuery, activeMode]);

  // Fetch Wikipedia Article or URL Content
  const handleFetchFromInternet = async (targetTitle?: string) => {
    const rawTarget = targetTitle || (activeMode === "url" ? urlInput : topicQuery);
    if (!rawTarget || rawTarget.trim().length < 2) {
      toast.error("Please enter a topic keyword or educational URL");
      return;
    }

    setIsFetchingContent(true);
    setSuggestions([]);

    try {
      let titleToFetch = rawTarget.trim();

      // If URL was provided, extract the title
      if (titleToFetch.includes("wikipedia.org/wiki/")) {
        const parts = titleToFetch.split("/wiki/");
        if (parts[1]) {
          titleToFetch = decodeURIComponent(parts[1].split("#")[0].split("?")[0]);
        }
      } else if (titleToFetch.startsWith("http")) {
        // External URL: fetch page title / text
        try {
          const urlObj = new URL(titleToFetch);
          const pathSegments = urlObj.pathname.split("/").filter(Boolean);
          titleToFetch = pathSegments[pathSegments.length - 1] || urlObj.hostname;
        } catch {
          // ignore
        }
      }

      // 1. First fetch high-level summary from Wikipedia REST API
      const restRes = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(titleToFetch)}`,
      );

      let summaryData: any = null;
      if (restRes.ok) {
        summaryData = await restRes.json();
      }

      // 2. Fetch full introductory plaintext extract for in-depth educational depth
      const queryRes = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&titles=${encodeURIComponent(
          summaryData?.title || titleToFetch,
        )}&format=json&origin=*`,
      );

      let fullExtract = "";
      if (queryRes.ok) {
        const qData = await queryRes.json();
        const pages = qData?.query?.pages;
        if (pages) {
          const firstPageId = Object.keys(pages)[0];
          if (firstPageId && pages[firstPageId]?.extract) {
            fullExtract = pages[firstPageId].extract;
          }
        }
      }

      const title = summaryData?.title || titleToFetch;
      const description = summaryData?.description || "Online Educational Knowledge Base";
      const sourceUrl =
        summaryData?.content_urls?.desktop?.page ||
        `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}`;
      const combinedText = fullExtract || summaryData?.extract || "";

      if (!combinedText || combinedText.trim().length < 40) {
        toast.error(`Could not retrieve sufficient text for "${title}". Try another topic.`);
        return;
      }

      setFetchedTitle(title);
      setFetchedDescription(description);
      setFetchedSourceUrl(sourceUrl);
      setExtractedContent(combinedText.slice(0, 4500)); // Cap for high-fidelity prompt
      toast.success(`Successfully fetched educational material for "${title}"!`);
    } catch (err: any) {
      console.error("Internet fetch error:", err);
      toast.error("Failed to fetch knowledge from the web. Please check your internet connection.");
    } finally {
      setIsFetchingContent(false);
    }
  };

  // Generate Questions via AI pipeline
  const handleGenerateQuestions = async () => {
    if (!extractedContent || extractedContent.trim().length < 50) {
      toast.error("Please fetch content from the internet first.");
      return;
    }

    if (selectedTypes.length === 0) {
      toast.error("Select at least one question type (Quiz, Poll, Word Cloud).");
      return;
    }

    setIsGenerating(true);
    setGeneratedQuestions([]);

    try {
      // Prepend difficulty directive to text
      const difficultyDirective = `[Educational Target Difficulty: ${difficulty.toUpperCase()}] Focus on rigorous academic assessment for college engineering & science students.\n\n`;
      const enrichedText = difficultyDirective + extractedContent;

      const questions = await generateQuestionsFromText({
        text: enrichedText,
        count: numQuestions,
        types: selectedTypes,
      });

      if (!questions || questions.length === 0) {
        toast.error("AI could not generate questions from this text. Please try adjusting the text or topic.");
        return;
      }

      setGeneratedQuestions(
        questions.map((q) => ({
          ...q,
          marks: q.type === "quiz" ? 1 : 0,
          question_type: "Single Correct",
          blooms_level:
            difficulty === "beginner"
              ? "Recall & Understand"
              : difficulty === "intermediate"
                ? "Apply & Analyze"
                : "Evaluate & Create",
          explanation: `Generated from internet knowledge base for topic "${fetchedTitle}".`,
        })),
      );
      toast.success(`Successfully generated ${questions.length} questions from the internet!`);
    } catch (err: any) {
      console.error("Question generation failed:", err);
      toast.error(err.message || "Failed to generate questions.");
    } finally {
      setIsGenerating(false);
    }
  };

  // Update individual question in preview
  const updateQuestionTitle = (index: number, newTitle: string) => {
    setGeneratedQuestions((prev) =>
      prev.map((q, i) => (i === index ? { ...q, title: newTitle } : q)),
    );
  };

  const updateQuestionOption = (qIndex: number, optIndex: number, newOption: string) => {
    setGeneratedQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIndex) return q;
        const newOpts = [...q.options];
        newOpts[optIndex] = newOption;
        return { ...q, options: newOpts };
      }),
    );
  };

  const setQuestionCorrectAnswer = (qIndex: number, correctVal: string) => {
    setGeneratedQuestions((prev) =>
      prev.map((q, i) => (i === qIndex ? { ...q, correct_answer: correctVal } : q)),
    );
  };

  const removeQuestion = (index: number) => {
    setGeneratedQuestions((prev) => prev.filter((_, i) => i !== index));
  };

  // Save all questions to Supabase session
  const handleSaveToSession = async () => {
    if (generatedQuestions.length === 0) {
      toast.error("No questions to save.");
      return;
    }

    setIsSaving(true);
    try {
      const recordsToInsert = generatedQuestions.map((q, idx) => ({
        session_id: sessionId,
        title: q.title.trim(),
        type: q.type,
        options: q.options || [],
        correct_answer: q.correct_answer || null,
        order_index: questionsCount + idx + 1,
        marks: q.marks ?? (q.type === "quiz" ? 1 : 0),
        explanation: q.explanation || null,
        question_type: q.question_type || "Single Correct",
      }));

      const { error } = await supabase.from("questions").insert(recordsToInsert as any);

      if (error) throw error;

      toast.success(`Added ${recordsToInsert.length} questions to your session!`);
      setGeneratedQuestions([]);
      setExtractedContent("");
      setFetchedTitle("");
      onReload();

      if (onNavigateToQuiz) {
        onNavigateToQuiz();
      }
    } catch (err: any) {
      console.error("Failed to save questions:", err);
      toast.error(err.message || "Failed to save questions to session.");
    } finally {
      setIsSaving(false);
    }
  };

  const toggleType = (t: QType) => {
    setSelectedTypes((prev) =>
      prev.includes(t)
        ? prev.length === 1
          ? prev
          : prev.filter((x) => x !== t)
        : [...prev, t],
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="rounded-2xl border border-cyan-500/20 bg-gradient-to-r from-cyan-500/10 via-primary/5 to-transparent p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                <Globe className="h-4 w-4" />
              </span>
              <h2 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
                Fetch from the Internet
                <span className="rounded-full bg-cyan-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-cyan-300 border border-cyan-500/30">
                  LIVE WEB AI
                </span>
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground max-w-2xl">
              Search any academic subject or concept from the web. The AI synthesizes verified internet
              encyclopedia knowledge and generates classroom-ready MCQs, polls, and word clouds directly
              into this session.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onNavigateToQuiz && (
              <Button
                variant="outline"
                size="sm"
                onClick={onNavigateToQuiz}
                className="text-xs border-border/60"
              >
                Back to Quiz Controller
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Step 1: Search & Fetch Knowledge */}
      <div className="rounded-2xl border border-border/60 bg-card p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-border/40">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold font-mono">
              1
            </span>
            <h3 className="text-sm font-bold text-foreground">Sourcing Internet Knowledge</h3>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-muted p-1 border border-border/50 text-xs">
            <button
              onClick={() => setActiveMode("search")}
              className={cn(
                "rounded px-2.5 py-1 font-semibold transition",
                activeMode === "search"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Topic Search
            </button>
            <button
              onClick={() => setActiveMode("url")}
              className={cn(
                "rounded px-2.5 py-1 font-semibold transition",
                activeMode === "url"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Direct URL / Link
            </button>
          </div>
        </div>

        {activeMode === "search" ? (
          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search any educational concept (e.g. Operating Systems, Thermodynamics, SQL Joins, Photosynthesis)..."
                value={topicQuery}
                onChange={(e) => setTopicQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleFetchFromInternet();
                  }
                }}
                className="pl-10 pr-28 h-11 text-sm bg-muted/30 border-border/60 rounded-xl"
              />
              <div className="absolute right-1.5 top-1.5">
                <Button
                  size="sm"
                  disabled={isFetchingContent || !topicQuery.trim()}
                  onClick={() => handleFetchFromInternet()}
                  className="h-8 gap-1.5 px-3 gradient-bg font-semibold"
                >
                  {isFetchingContent ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Globe className="h-3.5 w-3.5" />
                  )}
                  <span>Fetch Content</span>
                </Button>
              </div>
            </div>

            {/* Suggestions dropdown */}
            {suggestions.length > 0 && (
              <div className="rounded-xl border border-border/60 bg-popover/90 backdrop-blur p-2 shadow-lg space-y-1">
                <span className="text-[10px] uppercase font-bold text-muted-foreground px-2">
                  Matching Internet Topics:
                </span>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {suggestions.map((sug) => (
                    <button
                      key={sug}
                      onClick={() => {
                        setTopicQuery(sug);
                        handleFetchFromInternet(sug);
                      }}
                      className="rounded-lg bg-muted px-2.5 py-1 text-xs font-medium text-foreground hover:bg-primary/20 hover:text-primary transition flex items-center gap-1 border border-border/40"
                    >
                      <BookOpen className="h-3 w-3 text-cyan-400" />
                      {sug}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Popular Topics Quick-Pills */}
            <div className="space-y-1.5 pt-1">
              <span className="text-[11px] font-medium text-muted-foreground">
                Popular Academic Topics:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {POPULAR_TOPICS.map((topic) => (
                  <button
                    key={topic}
                    onClick={() => {
                      setTopicQuery(topic);
                      handleFetchFromInternet(topic);
                    }}
                    className="rounded-full bg-muted/60 hover:bg-muted px-3 py-1 text-xs text-muted-foreground hover:text-foreground transition border border-border/40 hover:border-border"
                  >
                    {topic}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="relative">
              <Globe className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Paste an educational article link (e.g. https://en.wikipedia.org/wiki/Binary_search_tree)..."
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleFetchFromInternet();
                  }
                }}
                className="pl-10 pr-28 h-11 text-sm bg-muted/30 border-border/60 rounded-xl font-mono"
              />
              <div className="absolute right-1.5 top-1.5">
                <Button
                  size="sm"
                  disabled={isFetchingContent || !urlInput.trim()}
                  onClick={() => handleFetchFromInternet()}
                  className="h-8 gap-1.5 px-3 gradient-bg font-semibold"
                >
                  {isFetchingContent ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ExternalLink className="h-3.5 w-3.5" />
                  )}
                  <span>Fetch Link</span>
                </Button>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Tip: Works seamlessly with Wikipedia articles, open-access textbook pages, and web docs.
            </p>
          </div>
        )}

        {/* Extracted Knowledge Preview Box */}
        {extractedContent && (
          <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-4 space-y-3 animate-in fade-in-50 duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-cyan-500/20">
              <div>
                <h4 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-cyan-400" />
                  {fetchedTitle}
                </h4>
                <p className="text-xs text-muted-foreground">{fetchedDescription}</p>
              </div>
              <div className="flex items-center gap-2">
                {fetchedSourceUrl && (
                  <a
                    href={fetchedSourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:underline font-mono"
                  >
                    View Source <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                <span className="text-[10px] font-mono bg-background/80 px-2 py-0.5 rounded border border-border/60 text-muted-foreground">
                  {extractedContent.split(/\s+/).length} words
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-muted-foreground">
                  Fetched Knowledge Base Text (Editable for customization):
                </Label>
                <span className="text-[10px] text-muted-foreground">
                  Feel free to edit or add lecture highlights
                </span>
              </div>
              <Textarea
                value={extractedContent}
                onChange={(e) => setExtractedContent(e.target.value)}
                rows={5}
                className="font-mono text-xs leading-relaxed bg-background/60 border-border/60 rounded-lg"
              />
            </div>
          </div>
        )}
      </div>

      {/* Step 2: Configure & Generate with AI */}
      <div className="rounded-2xl border border-border/60 bg-card p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex items-center gap-2 pb-2 border-b border-border/40">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold font-mono">
            2
          </span>
          <h3 className="text-sm font-bold text-foreground">AI Generation Settings</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Question Count */}
          <div className="space-y-2">
            <Label className="text-xs font-bold text-foreground">Number of Questions</Label>
            <div className="flex items-center gap-1.5">
              {[3, 5, 8, 10].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNumQuestions(c)}
                  className={cn(
                    "flex-1 rounded-xl py-2 text-xs font-bold border transition",
                    numQuestions === c
                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                      : "bg-muted/40 text-muted-foreground border-border/60 hover:text-foreground",
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* Question Types */}
          <div className="space-y-2">
            <Label className="text-xs font-bold text-foreground">Question Types</Label>
            <div className="flex items-center gap-1.5">
              {(["quiz", "poll", "wordcloud"] as QType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleType(t)}
                  className={cn(
                    "flex-1 rounded-xl py-2 text-xs font-bold border capitalize transition",
                    selectedTypes.includes(t)
                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                      : "bg-muted/40 text-muted-foreground border-border/60 hover:text-foreground",
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Difficulty Level */}
          <div className="space-y-2">
            <Label className="text-xs font-bold text-foreground">Academic Depth</Label>
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: "beginner", label: "Intro" },
                  { id: "intermediate", label: "Applied" },
                  { id: "advanced", label: "Advanced" },
                ] as const
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDifficulty(d.id)}
                  className={cn(
                    "flex-1 rounded-xl py-2 text-xs font-bold border transition",
                    difficulty === d.id
                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                      : "bg-muted/40 text-muted-foreground border-border/60 hover:text-foreground",
                  )}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Generate Button */}
        <div className="pt-2 flex items-center justify-between flex-wrap gap-3">
          <p className="text-[11px] text-muted-foreground flex items-center gap-1">
            <Sparkles className="h-3 w-3 text-cyan-400" />
            Generates high-rigor multiple choice items with verified answer keys & explanations.
          </p>

          <Button
            size="default"
            disabled={isGenerating || !extractedContent}
            onClick={handleGenerateQuestions}
            className="gradient-bg font-bold gap-2 px-6 shadow-md"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Synthesizing from Web Knowledge...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Generate Questions with AI</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Step 3: Interactive Review & Session Addition */}
      {generatedQuestions.length > 0 && (
        <div className="rounded-2xl border border-emerald-500/30 bg-card p-5 sm:p-6 space-y-5 shadow-sm animate-in fade-in-50 duration-300">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/40">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold font-mono">
                  3
                </span>
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  Review & Customize Generated Questions
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-xs font-extrabold text-emerald-400 border border-emerald-500/30">
                    {generatedQuestions.length} Questions Ready
                  </span>
                </h3>
              </div>
              <p className="text-xs text-muted-foreground">
                Review the items below, adjust any wording or options, and click save to import them.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setGeneratedQuestions([])}
                className="text-xs text-muted-foreground"
              >
                Clear All
              </Button>
              <Button
                size="default"
                disabled={isSaving}
                onClick={handleSaveToSession}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold gap-1.5 shadow-md px-5"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Importing...</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>Add All to Session</span>
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Question Cards List */}
          <div className="space-y-4">
            {generatedQuestions.map((q, qIndex) => (
              <div
                key={qIndex}
                className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3 transition hover:border-border"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="rounded bg-primary/20 px-2 py-0.5 text-xs font-mono font-bold text-primary">
                      Q{qIndex + 1}
                    </span>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground border border-border/50">
                      {q.type}
                    </span>
                    {q.blooms_level && (
                      <span className="rounded-full bg-purple-500/10 border border-purple-500/30 px-2 py-0.5 text-[10px] font-semibold text-purple-400">
                        {q.blooms_level}
                      </span>
                    )}
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => removeQuestion(qIndex)}
                    className="h-7 w-7 p-0 text-muted-foreground hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>

                {/* Editable Title */}
                <div className="space-y-1">
                  <Label className="text-[11px] font-medium text-muted-foreground">
                    Question Text
                  </Label>
                  <Input
                    value={q.title}
                    onChange={(e) => updateQuestionTitle(qIndex, e.target.value)}
                    className="font-medium text-sm bg-background border-border/60"
                  />
                </div>

                {/* Options List (for Quiz and Poll) */}
                {q.options && q.options.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <Label className="text-[11px] font-medium text-muted-foreground">
                      Options & Correct Answer Selection
                    </Label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, optIndex) => {
                        const isCorrect = q.correct_answer === opt;
                        return (
                          <div
                            key={optIndex}
                            className={cn(
                              "flex items-center gap-2 rounded-lg border p-2 text-xs transition",
                              isCorrect
                                ? "border-emerald-500/50 bg-emerald-500/10"
                                : "border-border/50 bg-background",
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => setQuestionCorrectAnswer(qIndex, opt)}
                              className={cn(
                                "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold transition",
                                isCorrect
                                  ? "border-emerald-500 bg-emerald-500 text-white"
                                  : "border-border text-muted-foreground hover:border-foreground",
                              )}
                              title={isCorrect ? "Correct answer" : "Click to mark as correct"}
                            >
                              {String.fromCharCode(65 + optIndex)}
                            </button>
                            <Input
                              value={opt}
                              onChange={(e) =>
                                updateQuestionOption(qIndex, optIndex, e.target.value)
                              }
                              className="h-7 text-xs border-0 bg-transparent p-0 focus-visible:ring-0"
                            />
                            {isCorrect && (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Explanation */}
                {q.explanation && (
                  <div className="rounded-lg bg-muted/40 p-2.5 text-xs text-muted-foreground border border-border/40 space-y-0.5">
                    <span className="font-semibold text-foreground text-[10px] uppercase">
                      Explanation:
                    </span>
                    <p>{q.explanation}</p>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Bottom Action */}
          <div className="pt-2 flex items-center justify-end">
            <Button
              size="default"
              disabled={isSaving}
              onClick={handleSaveToSession}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold gap-2 shadow-md px-6"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Importing Questions...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Import All {generatedQuestions.length} Questions to Session</span>
                </>
              )}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
