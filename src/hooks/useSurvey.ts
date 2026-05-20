import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { SurveyQuestion, type ExportSettings, DEFAULT_EXPORT_SETTINGS } from '@/types/survey';
import { useAuth } from '@/hooks/useAuth';
import type { Json } from '@/integrations/supabase/types';
import { buildResponsesCsv, downloadCsv, slugify } from '@/lib/csv';
import { toast } from '@/hooks/use-toast';

export interface SurveyListItem {
  id: string;
  title: string;
  updated_at: string;
}

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

function generateSlug(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(36).padStart(2, '0'))
    .join('')
    .slice(0, 10);
}

export function useSurvey() {
  const { user } = useAuth();
  const [currentSurveyId, setCurrentSurveyId] = useState<string | null>(null);
  const [title, setTitle] = useState<string>('Untitled survey');
  const [questions, setQuestions] = useState<SurveyQuestion[]>([]);
  const [list, setList] = useState<SurveyListItem[]>([]);
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [loaded, setLoaded] = useState(false);
  const [isPublished, setIsPublished] = useState(false);
  const [publicSlug, setPublicSlug] = useState<string | null>(null);
  const [publishedAt, setPublishedAt] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [publishedTitle, setPublishedTitle] = useState<string | null>(null);
  const [publishedQuestions, setPublishedQuestions] = useState<SurveyQuestion[] | null>(null);
  const [responseCount, setResponseCount] = useState<number>(0);
  const [exportSettings, setExportSettingsState] = useState<ExportSettings | null>(null);

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipNextSave = useRef(false);
  const latest = useRef({ title, questions, currentSurveyId });
  const lastSavedSnapshot = useRef<string | null>(null);

  // Keep refs in sync with the latest state so the debounced save reads fresh values.
  latest.current = { title, questions, currentSurveyId };

  // Load list of user's surveys + most recent one (or create a draft)
  const refreshList = useCallback(async () => {
    if (!user) return [];
    const { data, error } = await supabase
      .from('surveys')
      .select('id, title, updated_at')
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false });
    if (error) {
      console.error('Failed to load surveys', error);
      return [];
    }
    setList(data ?? []);
    return data ?? [];
  }, [user]);

  const loadSurvey = useCallback(async (id: string) => {
    if (!user) return;
    const { data, error } = await supabase
      .from('surveys')
      .select('*')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (error || !data) {
      console.error('Failed to load survey', error);
      toast({ title: 'Load failed', description: 'Could not load the survey. Please try again.', variant: 'destructive' });
      return;
    }
    skipNextSave.current = true;
    setCurrentSurveyId(data.id);
    setTitle(data.title);
    setQuestions((data.questions as unknown as SurveyQuestion[]) ?? []);
    setIsPublished(!!data.is_published);
    setPublicSlug(data.public_slug ?? null);
    setPublishedAt(data.published_at ?? null);
    setUpdatedAt(data.updated_at ?? null);
    setPublishedTitle(data.published_title ?? null);
    setPublishedQuestions(
      (data.published_questions as unknown as SurveyQuestion[] | null) ?? null
    );
    setExportSettingsState(
      ((data as unknown as { export_settings?: ExportSettings | null }).export_settings) ?? null
    );
  }, [user]);

  const createNew = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from('surveys')
      .insert({ user_id: user.id, title: 'Untitled survey', questions: [] as unknown as Json })
      .select('*')
      .single();
    if (error || !data) {
      console.error('Failed to create survey', error);
      toast({ title: 'Create failed', description: 'Could not create a new survey. Please try again.', variant: 'destructive' });
      return;
    }
    skipNextSave.current = true;
    setCurrentSurveyId(data.id);
    setTitle(data.title);
    setQuestions([]);
    setIsPublished(false);
    setPublicSlug(null);
    setPublishedAt(null);
    setUpdatedAt(data.updated_at ?? null);
    setPublishedTitle(null);
    setPublishedQuestions(null);
    setExportSettingsState(null);
    await refreshList();
  }, [user, refreshList]);

  // On sign-in, hydrate the most recent survey (or create one)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user) {
        setCurrentSurveyId(null);
        setList([]);
        setLoaded(true);
        return;
      }
      setLoaded(false);
      const items = await refreshList();
      if (cancelled) return;
      if (items.length > 0) {
        await loadSurvey(items[0].id);
      } else {
        await createNew();
      }
      if (!cancelled) setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Live response counter: only counts rows (head: true) — no row data fetched.
  useEffect(() => {
    if (!user || !currentSurveyId) {
      setResponseCount(0);
      return;
    }
    let cancelled = false;
    const fetchCount = async () => {
      const { count, error } = await supabase
        .from('survey_responses')
        .select('id', { count: 'exact', head: true })
        .eq('survey_id', currentSurveyId);
      if (!cancelled && !error) setResponseCount(count ?? 0);
    };
    fetchCount();
    const channel = supabase
      .channel(`responses-count-${currentSurveyId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'survey_responses', filter: `survey_id=eq.${currentSurveyId}` },
        () => fetchCount()
      )
      .subscribe();
    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [user, currentSurveyId]);

  // Debounced autosave — robust against re-renders.
  // The effect only schedules; the timer is cleared on unmount, not on every dep change.
  const scheduleSave = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setStatus('saving');
    saveTimer.current = setTimeout(async () => {
      const { currentSurveyId: id, title: t, questions: qs } = latest.current;
      if (!id) return;
      const { error } = await supabase
        .from('surveys')
        .update({ title: t, questions: qs as unknown as Json })
        .eq('id', id);
      if (error) {
        console.error('Save failed', error);
        setStatus('error');
      } else {
        lastSavedSnapshot.current = JSON.stringify({ t, qs });
        setStatus('saved');
        setUpdatedAt(new Date().toISOString());
        refreshList();
      }
    }, 800);
  }, [refreshList]);

  useEffect(() => {
    if (!user || !currentSurveyId) return;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      lastSavedSnapshot.current = JSON.stringify({ t: title, qs: questions });
      return;
    }
    const snapshot = JSON.stringify({ t: title, qs: questions });
    if (snapshot === lastSavedSnapshot.current) return;
    scheduleSave();
  }, [title, questions, currentSurveyId, user, scheduleSave]);

  // Cleanup the pending timer once, on unmount only.
  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, []);

  const deleteSurvey = useCallback(
    async (id: string) => {
      if (!user) return;
      const { error } = await supabase
        .from('surveys')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id);
      if (error) {
        console.error('Delete failed', error);
        toast({ title: 'Delete failed', description: 'Could not delete the survey. Please try again.', variant: 'destructive' });
        return;
      }
      const items = await refreshList();
      if (id === currentSurveyId) {
        if (items.length > 0) {
          await loadSurvey(items[0].id);
        } else {
          await createNew();
        }
      }
    },
    [user, currentSurveyId, refreshList, loadSurvey, createNew]
  );

  const publish = useCallback(async () => {
    if (!currentSurveyId) return null;
    let slug = publicSlug ?? generateSlug();
    const now = new Date().toISOString();
    let { error } = await supabase
      .from('surveys')
      .update({
        is_published: true,
        public_slug: slug,
        published_at: now,
        published_title: title,
        published_questions: questions as unknown as Json,
      })
      .eq('id', currentSurveyId);
    // Retry once on slug uniqueness collision
    if (error && !publicSlug) {
      slug = generateSlug();
      ({ error } = await supabase
        .from('surveys')
        .update({
          is_published: true,
          public_slug: slug,
          published_at: now,
          published_title: title,
          published_questions: questions as unknown as Json,
        })
        .eq('id', currentSurveyId));
    }
    if (error) {
      console.error('Publish failed', error);
      toast({ title: 'Publish failed', description: 'Could not publish the survey. Please try again.', variant: 'destructive' });
      return null;
    }
    setIsPublished(true);
    setPublicSlug(slug);
    setPublishedAt(now);
    setPublishedTitle(title);
    setPublishedQuestions(questions);
    return slug;
  }, [currentSurveyId, publicSlug, title, questions]);

  const republish = useCallback(async () => {
    if (!currentSurveyId || !publicSlug) return null;
    const now = new Date().toISOString();
    const { error } = await supabase
      .from('surveys')
      .update({
        is_published: true,
        published_at: now,
        published_title: title,
        published_questions: questions as unknown as Json,
      })
      .eq('id', currentSurveyId);
    if (error) {
      console.error('Republish failed', error);
      toast({ title: 'Republish failed', description: 'Could not republish the survey. Please try again.', variant: 'destructive' });
      return null;
    }
    setIsPublished(true);
    setPublishedAt(now);
    setPublishedTitle(title);
    setPublishedQuestions(questions);
    return publicSlug;
  }, [currentSurveyId, publicSlug, title, questions]);

  const unpublish = useCallback(async () => {
    if (!currentSurveyId) return;
    const { error } = await supabase
      .from('surveys')
      .update({ is_published: false })
      .eq('id', currentSurveyId);
    if (error) {
      console.error('Unpublish failed', error);
      toast({ title: 'Unpublish failed', description: 'Could not unpublish the survey. Please try again.', variant: 'destructive' });
      return;
    }
    setIsPublished(false);
  }, [currentSurveyId]);

  const saveExportSettings = useCallback(
    async (next: ExportSettings) => {
      if (!currentSurveyId) return;
      const { error } = await supabase
        .from('surveys')
        // export_settings was added via migration; types may not include it yet
        .update({ export_settings: next as unknown as Json } as never)
        .eq('id', currentSurveyId);
      if (error) {
        console.error('Failed to save export settings', error);
        toast({ title: 'Save failed', variant: 'destructive' });
        return;
      }
      setExportSettingsState(next);
      toast({ title: 'Export settings saved' });
    },
    [currentSurveyId]
  );

  const downloadResponsesCsv = useCallback(async (override?: ExportSettings) => {
    if (!currentSurveyId) return;
    const { data, error } = await supabase
      .rpc('get_decrypted_responses', { p_survey_id: currentSurveyId, p_limit: null });
    if (error) {
      console.error('Failed to fetch responses', error);
      toast({ title: 'Download failed', description: 'An unexpected error occurred. Please try again.', variant: 'destructive' });
      return;
    }
    if (!data || data.length === 0) {
      toast({ title: 'No responses yet', description: 'This survey has no submissions to export.' });
      return;
    }
    const rows = data as unknown as Array<{
      id: string;
      questions_snapshot: unknown;
      answers: unknown;
    }>;
    const settings = override ?? exportSettings ?? DEFAULT_EXPORT_SETTINGS;
    const csv = buildResponsesCsv(rows, settings);
    const date = new Date().toISOString().slice(0, 10);
    downloadCsv(`${slugify(title)}-responses-${date}.csv`, csv);
    toast({ title: 'CSV downloaded', description: `${data.length} response${data.length === 1 ? '' : 's'} exported.` });
  }, [currentSurveyId, title, exportSettings]);

  const fetchResponseSample = useCallback(
    async (limit = 3) => {
      if (!currentSurveyId) return [];
      const { data, error } = await supabase
        .rpc('get_decrypted_responses', { p_survey_id: currentSurveyId, p_limit: limit });
      if (error || !data) return [];
      return data as unknown as Array<{
        id: string;
        questions_snapshot: unknown;
        answers: unknown;
      }>;
    },
    [currentSurveyId]
  );

  return {
    currentSurveyId,
    title,
    setTitle,
    questions,
    setQuestions,
    list,
    status,
    loaded,
    loadSurvey,
    createNew,
    deleteSurvey,
    refreshList,
    isPublished,
    publicSlug,
    publishedAt,
    updatedAt,
    publish,
    republish,
    unpublish,
    downloadResponsesCsv,
    responseCount,
    exportSettings,
    saveExportSettings,
    fetchResponseSample,
    hasUnpublishedChanges:
      isPublished &&
      (publishedTitle !== title ||
        JSON.stringify(publishedQuestions ?? []) !== JSON.stringify(questions)),
  };
}