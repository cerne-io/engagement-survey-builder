import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Check, ChevronDown, Copy, Download, ExternalLink, Eye, FilePlus, FileText, Globe, Loader2, LogIn, LogOut, Mail, RefreshCw, Send, Settings, Trash2, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { ExportSettings, SurveyQuestion } from '@/types/survey';
import type { SurveyResponseRow } from '@/lib/csv';
import { ExportSettingsDialog } from './ExportSettingsDialog';
import { ExportCsvDialog } from './ExportCsvDialog';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import type { SaveStatus, SurveyListItem } from '@/hooks/useSurvey';
import { toast } from '@/hooks/use-toast';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface SurveyHeaderProps {
  onPreview: () => void;
  title?: string;
  onTitleChange?: (title: string) => void;
  saveStatus?: SaveStatus;
  surveys?: SurveyListItem[];
  currentSurveyId?: string | null;
  onSelectSurvey?: (id: string) => void;
  onNewSurvey?: () => void;
  onDeleteSurvey?: (id: string) => void;
  isPublished?: boolean;
  publicSlug?: string | null;
  publishedAt?: string | null;
  updatedAt?: string | null;
  hasUnpublishedChanges?: boolean;
  onPublish?: () => Promise<string | null> | void;
  onRepublish?: () => Promise<string | null> | void;
  onUnpublish?: () => Promise<void> | void;
  onDownloadCsv?: (override?: ExportSettings) => void | Promise<void>;
  canDownloadCsv?: boolean;
  responseCount?: number;
  exportSettings?: ExportSettings | null;
  onSaveExportSettings?: (next: ExportSettings) => void | Promise<void>;
  questions?: SurveyQuestion[];
  fetchResponseSample?: (limit: number) => Promise<SurveyResponseRow[]>;
}

export function SurveyHeader({
  onPreview,
  title,
  onTitleChange,
  saveStatus = 'idle',
  surveys = [],
  currentSurveyId,
  onSelectSurvey,
  onNewSurvey,
  onDeleteSurvey,
  isPublished = false,
  publicSlug = null,
  publishedAt = null,
  updatedAt = null,
  hasUnpublishedChanges = false,
  onPublish,
  onRepublish,
  onUnpublish,
  onDownloadCsv,
  canDownloadCsv = false,
  responseCount = 0,
  exportSettings = null,
  onSaveExportSettings,
  questions = [],
  fetchResponseSample,
}: SurveyHeaderProps) {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const publicUrl = publicSlug ? `${window.location.origin}/s/${publicSlug}` : null;
  const userInitial = user?.email?.charAt(0).toUpperCase() ?? '?';

  const copyLink = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      toast({ title: 'Link copied', description: publicUrl });
    } catch {
      toast({ title: 'Copy failed', variant: 'destructive' });
    }
  };

  const handlePublish = async () => {
    const slug = await onPublish?.();
    if (slug) {
      const url = `${window.location.origin}/s/${slug}`;
      try {
        await navigator.clipboard.writeText(url);
        toast({ title: 'Survey published', description: `Link copied: ${url}` });
      } catch {
        toast({ title: 'Survey published', description: url });
      }
    }
  };

  return (
    <>
    <header className="h-14 border-b bg-background flex items-center justify-between px-6 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <h1 className="text-lg font-semibold tracking-tight shrink-0">Engagement Survey Builder</h1>
        {user && onTitleChange && (
          <>
            <span className="text-muted-foreground">/</span>
            <Input
              value={title ?? ''}
              onChange={(e) => onTitleChange(e.target.value)}
              className="h-8 w-64 border-transparent hover:border-input focus-visible:border-input bg-transparent"
              placeholder="Untitled survey"
            />
            <SaveIndicator status={saveStatus} />
          </>
        )}
        {!user && (
          <span className="text-xs text-muted-foreground hidden sm:inline">
            Sign in to save your work
          </span>
        )}
      </div>
      <div className="flex items-center gap-2">
        {user && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <FileText className="mr-1.5 h-4 w-4" />
                My Surveys
                <ChevronDown className="ml-1 h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuItem onClick={() => onNewSurvey?.()}>
                <FilePlus className="mr-2 h-4 w-4" />
                New survey
              </DropdownMenuItem>
              {surveys.length > 0 && <DropdownMenuSeparator />}
              {surveys.length > 0 && <DropdownMenuLabel>Recent</DropdownMenuLabel>}
              {surveys.map((s) => (
                <DropdownMenuItem
                  key={s.id}
                  onClick={() => onSelectSurvey?.(s.id)}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {s.id === currentSurveyId ? (
                      <Check className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <span className="w-3.5" />
                    )}
                    <span className="truncate">{s.title || 'Untitled survey'}</span>
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      if (confirm(`Delete "${s.title || 'Untitled survey'}"?`)) {
                        onDeleteSurvey?.(s.id);
                      }
                    }}
                    className="opacity-60 hover:opacity-100 hover:text-destructive"
                    aria-label="Delete survey"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <Button variant="outline" size="sm" onClick={onPreview}>
          <Eye className="mr-1.5 h-4 w-4" />
          Preview
        </Button>
        {isPublished && publicUrl ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="default">
                <Globe className="mr-1.5 h-4 w-4" />
                Published
                {hasUnpublishedChanges && (
                  <Badge variant="secondary" className="ml-2 h-5 px-1.5 text-[10px]">
                    Unsaved
                  </Badge>
                )}
                <ChevronDown className="ml-1 h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuLabel className="font-normal">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Responses</span>
                  <span className="text-xs font-semibold tabular-nums">{responseCount}</span>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="font-normal">
                <p className="text-xs text-muted-foreground">Public link</p>
                <p className="text-xs font-mono truncate mt-0.5">{publicUrl}</p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={copyLink}>
                <Copy className="mr-2 h-4 w-4" /> Copy link
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => window.open(publicUrl, '_blank')}>
                <ExternalLink className="mr-2 h-4 w-4" /> Open link
              </DropdownMenuItem>
              {hasUnpublishedChanges && (
                <DropdownMenuItem onClick={() => onRepublish?.()}>
                  <RefreshCw className="mr-2 h-4 w-4" /> Republish with latest changes
                </DropdownMenuItem>
              )}
              {canDownloadCsv && (
                <DropdownMenuItem onClick={() => setExportOpen(true)}>
                  <Download className="mr-2 h-4 w-4" /> Download responses CSV
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => onUnpublish?.()}
                className="text-destructive focus:text-destructive"
              >
                <XCircle className="mr-2 h-4 w-4" /> Unpublish
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <Button size="sm" onClick={handlePublish} disabled={!user || !currentSurveyId}>
            <Send className="mr-1.5 h-4 w-4" />
            Publish
          </Button>
        )}
        {user ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 rounded-full"
                aria-label="Account menu"
              >
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="bg-primary text-primary-foreground text-xs font-semibold">
                    {userInitial}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="font-normal">
                <div className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <span className="text-xs truncate">{user.email}</span>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {canDownloadCsv && !isPublished && (
                <DropdownMenuItem onClick={() => setExportOpen(true)}>
                  <Download className="mr-2 h-4 w-4" /> Download responses CSV
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onClick={() => setSettingsOpen(true)}
                disabled={!currentSurveyId}
              >
                <Settings className="mr-2 h-4 w-4" /> Settings
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => signOut()}>
                <LogOut className="mr-2 h-4 w-4" /> Sign Out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <Button variant="outline" size="sm" onClick={() => navigate('/auth')}>
            <LogIn className="mr-1.5 h-4 w-4" />
            Sign In
          </Button>
        )}
      </div>
    </header>
    <ExportSettingsDialog
      open={settingsOpen}
      onOpenChange={setSettingsOpen}
      value={exportSettings}
      onSave={async (next) => {
        await onSaveExportSettings?.(next);
      }}
      questions={questions}
      fetchSample={fetchResponseSample ?? (async () => [])}
    />
    <ExportCsvDialog
      open={exportOpen}
      onOpenChange={setExportOpen}
      defaults={exportSettings}
      onDownload={async (settings, saveAsDefault) => {
        if (saveAsDefault) await onSaveExportSettings?.(settings);
        await onDownloadCsv?.(settings);
      }}
      questions={questions}
      fetchSample={fetchResponseSample ?? (async () => [])}
    />
    </>
  );
}

function SaveIndicator({ status }: { status: SaveStatus }) {
  if (status === 'idle') return null;
  if (status === 'saving') {
    return (
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        <Loader2 className="h-3 w-3 animate-spin" />
        Saving…
      </span>
    );
  }
  if (status === 'saved') {
    return (
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        <Check className="h-3 w-3" />
        Saved
      </span>
    );
  }
  return <span className="text-xs text-destructive">Save failed</span>;
}
