// Database type definitions for Legal Connect

export type UserRole = 'lawyer' | 'client' | 'researcher';
export type CaseStatus = 'pending' | 'in_review' | 'active' | 'completed' | 'closed';
export type VerificationStatus = 'pending' | 'verified' | 'rejected';
export type ConsultationStatus = 'pending' | 'accepted' | 'rejected' | 'completed';
export type DocumentType = 'legal_notice' | 'judgment' | 'contract' | 'property' | 'evidence' | 'other';
export type AnalysisStatus = 'pending' | 'processing' | 'completed' | 'failed';
export type CaseOutcome = 'won' | 'partly_won' | 'settled' | 'advised' | 'lost';
export type InsightType = 'prediction' | 'precedent' | 'recommendation' | 'analysis';
export type NotificationType = 'case_update' | 'message' | 'consultation' | 'rating' | 'system';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  phone?: string;
  profile_picture?: string; // path inside the private "avatars" bucket
  preferences: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface LawyerProfile {
  id: string;
  user_id: string;
  specialization?: string[];
  bar_registration_number?: string | null;
  verification_status: VerificationStatus;
  years_of_experience?: number;
  languages?: string[];
  working_hours?: Record<string, unknown>;
  consultation_fee?: number;
  location?: string;
  bio?: string;
  headline?: string | null;
  education?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Case {
  id: string;
  client_id: string;
  lawyer_id?: string;
  case_title: string;
  case_type?: string;
  description?: string;
  status: CaseStatus;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  created_at: string;
  updated_at: string;
}

export interface Document {
  id: string;
  uploaded_by: string;
  case_id: string | null;
  document_name: string;
  document_type: DocumentType;
  file_path: string;
  file_type: string | null;
  file_size: number | null;
  analysis_status: AnalysisStatus;
  analysis_result: Record<string, unknown> | null;
  created_at: string;
}

export interface SimilarCase {
  name: string;
  outcome: string;
  similarity: number;
}

export interface CaseInsight {
  id: string;
  user_id: string;
  document_id: string | null;
  case_id: string | null;
  insight_type: InsightType;
  case_title: string | null;
  prediction_summary: string | null;
  analysis_summary: string | null;
  key_findings: string[] | null;
  similar_cases: SimilarCase[] | null;
  confidence_score: number | null; // 0-100
  created_at: string;
  documents?: Pick<Document, 'id' | 'document_name' | 'document_type' | 'created_at'> | null;
}

export interface ConsultationRequest {
  id: string;
  client_id: string;
  lawyer_id: string;
  case_id: string | null;
  case_type: string | null;
  preferred_date: string | null;
  message: string | null;
  lawyer_response: string | null;
  status: ConsultationStatus;
  scheduled_time: string | null;
  created_at: string;
  updated_at: string;
}

// Row of the consultation_details view.
export interface ConsultationDetails extends ConsultationRequest {
  lawyer_name: string;
  client_name: string;
}

// Row of the lawyer_directory view: verified lawyers only, no contact details.
export interface LawyerDirectoryEntry {
  id: string;
  user_id: string;
  full_name: string;
  specialization: string[];
  bar_registration_number: string | null;
  years_of_experience: number | null;
  languages: string[];
  consultation_fee: number | null;
  location: string | null;
  bio: string | null;
  average_rating: number;
  total_reviews: number;
  headline: string | null;
  education: string | null;
  is_demo: boolean;
  profile_picture: string | null;
  resolved_cases: Record<string, number>; // by practice area
  completed_here: number;
}

// A past case a lawyer lists on their own profile.
export interface LawyerCase {
  id: string;
  lawyer_id: string;
  title: string;
  case_type: string;
  outcome: CaseOutcome;
  court: string | null;
  year: number;
  summary: string | null;
  created_at: string;
}

// Row of the lawyer_reviews view: no client details.
export type LawyerReview = Pick<Rating, 'id' | 'lawyer_id' | 'rating' | 'created_at'> & { review: string | null };

export interface Rating {
  id: string;
  lawyer_id: string;
  client_id: string;
  consultation_id: string;
  rating: number;
  review?: string;
  created_at: string;
}

export interface Message {
  id: string;
  sender_id: string;
  receiver_id: string;
  consultation_id: string;
  message: string;
  read: boolean;
  created_at: string;
}

export interface ResearchDocument {
  id: string;
  uploaded_by: string;
  title: string;
  document_type?: string;
  category?: string;
  tags?: string[];
  file_path: string;
  summary?: string;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: NotificationType;
  read: boolean;
  link?: string;
  created_at: string;
}
