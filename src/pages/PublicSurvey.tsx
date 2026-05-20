import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { SurveyQuestion } from '@/types/survey';
import { PreviewMode } from '@/components/survey/PreviewMode';
import { Loader2 } from 'lucide-react';

export default function PublicSurvey() {
  const { slug } = useParams<{ slug: string }>();
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState<string>('');
  const [questions, setQuestions] = useState<SurveyQuestion[] | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [surveyId, setSurveyId] = useState<string>('');
  const [publicSlug, setPublicSlug] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!slug) return;
      setLoading(true);
      const { data, error } = await supabase
        .from('published_surveys')
        .select('id, public_slug, published_title, published_questions, is_published')
        .eq('public_slug', slug)
        .eq('is_published', true)
        .maybeSingle();
      if (cancelled) return;
      if (error || !data) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      setTitle(data.published_title ?? 'Untitled survey');
      setQuestions((data.published_questions as unknown as SurveyQuestion[]) ?? []);
      setSurveyId(data.id);
      setPublicSlug(data.public_slug ?? slug);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (title) document.title = `${title} — Survey`;
  }, [title]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (notFound || !questions) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <h1 className="text-2xl font-semibold mb-2">Survey not found</h1>
        <p className="text-muted-foreground max-w-md">
          This survey link is invalid or has been unpublished by its owner.
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="h-14 border-b bg-background flex items-center px-6 shrink-0">
        <h1 className="text-base font-semibold tracking-tight truncate">{title}</h1>
      </header>
      <div className="flex-1 relative">
        <PreviewMode
          questions={questions}
          onClose={() => { /* no-op for public view */ }}
          mode="collect"
          collectContext={{
            surveyId,
            publicSlug,
            publishedTitle: title,
          }}
        />
      </div>
    </div>
  );
}