export type QuestionType =
  | 'short-answer'
  | 'long-answer'
  | 'multiple-choice'
  | 'checkboxes'
  | 'dropdown'
  | 'image-choice'
  | 'image-ranking'
  | 'star-rating'
  | 'likert-scale'
  | 'slider'
  | 'slider-rating'
  | 'triangle'
  | 'email'
  | 'phone'
  | 'date-picker'
  | 'section-heading'
  | 'image-marker'
  | 'description'
  | 'page-break'
  | 'separator'
  | 'spacer';

export type QuestionCategory = 'Text' | 'Selection' | 'Rating' | 'Contact' | 'Layout';

export type CsvDelimiter = ',' | ';' | '\t' | '|';

export interface ExportSettings {
  responseId: {
    mode: 'uuid' | 'sequential';
    columnName: string;
  };
  delimiter: CsvDelimiter;
}

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  responseId: { mode: 'uuid', columnName: 'response_id' },
  delimiter: ',',
};

export interface QuestionTypeInfo {
  type: QuestionType;
  label: string;
  category: QuestionCategory;
  icon: string;
}

export interface ChoiceOption {
  id: string;
  label: string;
  imageUrl?: string;
}

export interface SliderConfig {
  leftLabel: string;
  rightLabel: string;
  min: number;
  max: number;
  step: number;
}

export interface SliderRatingItem {
  id: string;
  label: string;
}

export interface SliderRatingConfig {
  leftLabel: string;
  rightLabel: string;
  items: SliderRatingItem[];
}

export interface TriangleConfig {
  topLabel: string;
  bottomLeftLabel: string;
  bottomRightLabel: string;
}

export interface RankingConfig {
  topLabel: string;
  bottomLabel: string;
}

const MARKER_COLORS = [
  '#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6',
  '#EC4899', '#06B6D4', '#F97316', '#6366F1', '#14B8A6',
];

export function getDefaultMarkerColor(index: number): string {
  return MARKER_COLORS[index % MARKER_COLORS.length];
}

export interface MarkerDefinition {
  id: string;
  label: string;
  color: string;
}

export interface ImageMarkerConfig {
  imageUrl: string;
  multipleMarkers: boolean;
  markerLabel: string;
  markerDefinitions?: MarkerDefinition[];
}

export interface SurveyQuestion {
  id: string;
  type: QuestionType;
  label: string;
  placeholder: string;
  required: boolean;
  /**
   * Optional CSV export column name. When set, the slugified value is used
   * verbatim as the header. When blank, the header is auto-derived from the
   * question label. For multi-column types (triad apexes, slider-rating items,
   * checkbox options) per-sub-element labels are still appended.
   */
  exportName?: string;
  options?: ChoiceOption[];
  sliderConfig?: SliderConfig;
  sliderRatingConfig?: SliderRatingConfig;
  triangleConfig?: TriangleConfig;
  rankingConfig?: RankingConfig;
  imageMarkerConfig?: ImageMarkerConfig;
  spacerHeight?: number;
}

export const QUESTION_TYPES: QuestionTypeInfo[] = [
  { type: 'short-answer', label: 'Short Answer', category: 'Text', icon: 'Type' },
  { type: 'long-answer', label: 'Long Answer', category: 'Text', icon: 'AlignLeft' },
  { type: 'multiple-choice', label: 'Multiple Choice', category: 'Selection', icon: 'CircleDot' },
  { type: 'checkboxes', label: 'Checkboxes', category: 'Selection', icon: 'CheckSquare' },
  { type: 'dropdown', label: 'Dropdown', category: 'Selection', icon: 'ChevronDown' },
  { type: 'image-choice', label: 'Image Choice', category: 'Selection', icon: 'ImageIcon' },
  { type: 'image-ranking', label: 'Image Ranking', category: 'Rating', icon: 'ArrowUpDown' },
  { type: 'star-rating', label: 'Star Rating', category: 'Rating', icon: 'Star' },
  { type: 'likert-scale', label: 'Likert Scale', category: 'Rating', icon: 'BarChart3' },
  { type: 'slider', label: 'Slider', category: 'Rating', icon: 'SlidersHorizontal' },
  { type: 'slider-rating', label: 'Slider Rating', category: 'Rating', icon: 'BarChart3' },
  { type: 'triangle', label: 'Triangle', category: 'Rating', icon: 'Triangle' },
  { type: 'image-marker', label: 'Image Marker', category: 'Rating', icon: 'Crosshair' },
  { type: 'email', label: 'Email', category: 'Contact', icon: 'Mail' },
  { type: 'phone', label: 'Phone Number', category: 'Contact', icon: 'Phone' },
  { type: 'date-picker', label: 'Date Picker', category: 'Contact', icon: 'Calendar' },
  { type: 'section-heading', label: 'Section Heading', category: 'Layout', icon: 'Heading' },
  { type: 'description', label: 'Description', category: 'Layout', icon: 'FileText' },
  { type: 'page-break', label: 'Page Break', category: 'Layout', icon: 'SeparatorHorizontal' },
  { type: 'separator', label: 'Separator Line', category: 'Layout', icon: 'Minus' },
  { type: 'spacer', label: 'Whitespace', category: 'Layout', icon: 'Space' },
];

export function getDefaultLabel(type: QuestionType): string {
  const info = QUESTION_TYPES.find((q) => q.type === type);
  return info ? info.label : 'Question';
}

export function getDefaultPlaceholder(type: QuestionType): string {
  switch (type) {
    case 'short-answer': return 'Type your answer here...';
    case 'long-answer': return 'Type your detailed answer here...';
    case 'email': return 'name@example.com';
    case 'phone': return '+1 (555) 000-0000';
    case 'section-heading': return '';
    case 'description': return 'Add a description...';
    case 'page-break': return '';
    case 'separator': return '';
    case 'spacer': return '';
    default: return '';
  }
}

export function createQuestion(type: QuestionType): SurveyQuestion {
  const q: SurveyQuestion = {
    id: crypto.randomUUID(),
    type,
    label: getDefaultLabel(type),
    placeholder: getDefaultPlaceholder(type),
    required: false,
  };
  if (type === 'image-choice' || type === 'image-ranking') {
    q.options = [
      { id: crypto.randomUUID(), label: 'Option 1', imageUrl: '' },
      { id: crypto.randomUUID(), label: 'Option 2', imageUrl: '' },
      { id: crypto.randomUUID(), label: 'Option 3', imageUrl: '' },
    ];
  }
  if (type === 'image-ranking') {
    q.rankingConfig = { topLabel: 'Most Preferred', bottomLabel: 'Least Preferred' };
  }
  if (['multiple-choice', 'checkboxes', 'dropdown'].includes(type)) {
    q.options = [
      { id: crypto.randomUUID(), label: 'Option 1' },
      { id: crypto.randomUUID(), label: 'Option 2' },
      { id: crypto.randomUUID(), label: 'Option 3' },
    ];
  }
  if (type === 'likert-scale') {
    q.options = [
      { id: crypto.randomUUID(), label: 'Strongly Disagree' },
      { id: crypto.randomUUID(), label: 'Disagree' },
      { id: crypto.randomUUID(), label: 'Neutral' },
      { id: crypto.randomUUID(), label: 'Agree' },
      { id: crypto.randomUUID(), label: 'Strongly Agree' },
    ];
  }
  if (type === 'slider') {
    q.sliderConfig = { leftLabel: 'Low', rightLabel: 'High', min: 0, max: 100, step: 1 };
  }
  if (type === 'slider-rating') {
    q.sliderRatingConfig = {
      leftLabel: 'Not at all',
      rightLabel: 'Very much',
      items: [
        { id: crypto.randomUUID(), label: 'Item 1' },
        { id: crypto.randomUUID(), label: 'Item 2' },
        { id: crypto.randomUUID(), label: 'Item 3' },
      ],
    };
  }
  if (type === 'triangle') {
    q.triangleConfig = { topLabel: 'Top', bottomLeftLabel: 'Bottom Left', bottomRightLabel: 'Bottom Right' };
  }
  if (type === 'image-marker') {
    q.imageMarkerConfig = {
      imageUrl: '',
      multipleMarkers: false,
      markerLabel: 'Place your markers',
      markerDefinitions: [
        { id: crypto.randomUUID(), label: 'Marker 1', color: getDefaultMarkerColor(0) },
      ],
    };
  }
  if (type === 'spacer') {
    q.spacerHeight = 32;
  }
  return q;
}
