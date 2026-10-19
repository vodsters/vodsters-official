export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      banned_users: {
        Row: {
          banned_by: string | null
          created_at: string
          email: string | null
          reason: string | null
          user_id: string
        }
        Insert: {
          banned_by?: string | null
          created_at?: string
          email?: string | null
          reason?: string | null
          user_id: string
        }
        Update: {
          banned_by?: string | null
          created_at?: string
          email?: string | null
          reason?: string | null
          user_id?: string
        }
        Relationships: []
      }
      channel_profiles: {
        Row: {
          avatar_url: string | null
          banner_url: string | null
          created_at: string
          description: string | null
          display_name: string
          handle: string
          link_1: string | null
          link_2: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          banner_url?: string | null
          created_at?: string
          description?: string | null
          display_name: string
          handle: string
          link_1?: string | null
          link_2?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          banner_url?: string | null
          created_at?: string
          description?: string | null
          display_name?: string
          handle?: string
          link_1?: string | null
          link_2?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      content_reports: {
        Row: {
          created_at: string
          id: string
          note: string | null
          podcast_id: string | null
          reason: Database["public"]["Enums"]["report_reason"]
          reporter_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["report_status"]
          target_id: string
          target_type: Database["public"]["Enums"]["report_target"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          note?: string | null
          podcast_id?: string | null
          reason: Database["public"]["Enums"]["report_reason"]
          reporter_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          target_id: string
          target_type: Database["public"]["Enums"]["report_target"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          note?: string | null
          podcast_id?: string | null
          reason?: Database["public"]["Enums"]["report_reason"]
          reporter_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          target_id?: string
          target_type?: Database["public"]["Enums"]["report_target"]
          updated_at?: string
        }
        Relationships: []
      }
      creator_verification: {
        Row: {
          attempts: number
          consent_at: string | null
          consent_version: string | null
          created_at: string
          didit_session_id: string | null
          didit_user_uuid: string | null
          last_decision_reason: string | null
          session_started_at: string | null
          status: Database["public"]["Enums"]["verification_status"]
          updated_at: string
          upload_blocked: boolean
          user_id: string
        }
        Insert: {
          attempts?: number
          consent_at?: string | null
          consent_version?: string | null
          created_at?: string
          didit_session_id?: string | null
          didit_user_uuid?: string | null
          last_decision_reason?: string | null
          session_started_at?: string | null
          status?: Database["public"]["Enums"]["verification_status"]
          updated_at?: string
          upload_blocked?: boolean
          user_id: string
        }
        Update: {
          attempts?: number
          consent_at?: string | null
          consent_version?: string | null
          created_at?: string
          didit_session_id?: string | null
          didit_user_uuid?: string | null
          last_decision_reason?: string | null
          session_started_at?: string | null
          status?: Database["public"]["Enums"]["verification_status"]
          updated_at?: string
          upload_blocked?: boolean
          user_id?: string
        }
        Relationships: []
      }
      didit_webhook_events: {
        Row: {
          environment: string | null
          event_key: string
          id: string
          received_at: string
          session_id: string | null
          status: string | null
        }
        Insert: {
          environment?: string | null
          event_key: string
          id?: string
          received_at?: string
          session_id?: string | null
          status?: string | null
        }
        Update: {
          environment?: string | null
          event_key?: string
          id?: string
          received_at?: string
          session_id?: string | null
          status?: string | null
        }
        Relationships: []
      }
      identity_bans: {
        Row: {
          ban_number: number
          banned_at: string
          created_at: string
          created_by: string | null
          didit_blocklist_entry_id: string | null
          didit_session_id: string | null
          expires_at: string | null
          id: string
          lifted_at: string | null
          note: string | null
          user_id: string
        }
        Insert: {
          ban_number?: number
          banned_at?: string
          created_at?: string
          created_by?: string | null
          didit_blocklist_entry_id?: string | null
          didit_session_id?: string | null
          expires_at?: string | null
          id?: string
          lifted_at?: string | null
          note?: string | null
          user_id: string
        }
        Update: {
          ban_number?: number
          banned_at?: string
          created_at?: string
          created_by?: string | null
          didit_blocklist_entry_id?: string | null
          didit_session_id?: string | null
          expires_at?: string | null
          id?: string
          lifted_at?: string | null
          note?: string | null
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          actor_id: string
          comment_id: string | null
          created_at: string
          id: string
          podcast_id: string
          read: boolean
          snippet: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Insert: {
          actor_id: string
          comment_id?: string | null
          created_at?: string
          id?: string
          podcast_id: string
          read?: boolean
          snippet?: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Update: {
          actor_id?: string
          comment_id?: string | null
          created_at?: string
          id?: string
          podcast_id?: string
          read?: boolean
          snippet?: string
          type?: Database["public"]["Enums"]["notification_type"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "podcast_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_podcast_id_fkey"
            columns: ["podcast_id"]
            isOneToOne: false
            referencedRelation: "podcasts"
            referencedColumns: ["id"]
          },
        ]
      }
      podcast_comments: {
        Row: {
          body: string
          created_at: string
          edited: boolean
          id: string
          parent_id: string | null
          podcast_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          edited?: boolean
          id?: string
          parent_id?: string | null
          podcast_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          edited?: boolean
          id?: string
          parent_id?: string | null
          podcast_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "podcast_comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "podcast_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "podcast_comments_podcast_id_fkey"
            columns: ["podcast_id"]
            isOneToOne: false
            referencedRelation: "podcasts"
            referencedColumns: ["id"]
          },
        ]
      }
      podcast_views: {
        Row: {
          created_at: string
          id: string
          last_watched_at: string
          podcast_id: string
          user_id: string | null
          visitor_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          last_watched_at?: string
          podcast_id: string
          user_id?: string | null
          visitor_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          last_watched_at?: string
          podcast_id?: string
          user_id?: string | null
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "podcast_views_podcast_id_fkey"
            columns: ["podcast_id"]
            isOneToOne: false
            referencedRelation: "podcasts"
            referencedColumns: ["id"]
          },
        ]
      }
      podcast_vote_counts: {
        Row: {
          dislikes: number
          likes: number
          podcast_id: string
          updated_at: string
        }
        Insert: {
          dislikes?: number
          likes?: number
          podcast_id: string
          updated_at?: string
        }
        Update: {
          dislikes?: number
          likes?: number
          podcast_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "podcast_vote_counts_podcast_id_fkey"
            columns: ["podcast_id"]
            isOneToOne: true
            referencedRelation: "podcasts"
            referencedColumns: ["id"]
          },
        ]
      }
      podcast_votes: {
        Row: {
          created_at: string
          id: string
          podcast_id: string
          updated_at: string
          user_id: string
          value: Database["public"]["Enums"]["vote_value"]
        }
        Insert: {
          created_at?: string
          id?: string
          podcast_id: string
          updated_at?: string
          user_id: string
          value: Database["public"]["Enums"]["vote_value"]
        }
        Update: {
          created_at?: string
          id?: string
          podcast_id?: string
          updated_at?: string
          user_id?: string
          value?: Database["public"]["Enums"]["vote_value"]
        }
        Relationships: [
          {
            foreignKeyName: "podcast_votes_podcast_id_fkey"
            columns: ["podcast_id"]
            isOneToOne: false
            referencedRelation: "podcasts"
            referencedColumns: ["id"]
          },
        ]
      }
      podcasts: {
        Row: {
          category: string
          channel_avatar: string | null
          channel_name: string | null
          created_at: string
          description: string | null
          discord_announced_at: string | null
          duration_seconds: number | null
          id: string
          og_image_url: string | null
          r2_original_key: string | null
          r2_playback_key: string | null
          r2_media_prefix: string | null
          r2_thumbnail_key: string | null
          source_size_bytes: number | null
          processing_error: string | null
          processing_worker_id: string | null
          processing_claimed_at: string | null
          processing_attempts: number
          status: string
          thumbnail_url: string | null
          title: string
          updated_at: string
          user_id: string
          views: number
          visibility: string
        }
        Insert: {
          category?: string
          channel_avatar?: string | null
          channel_name?: string | null
          created_at?: string
          description?: string | null
          discord_announced_at?: string | null
          duration_seconds?: number | null
          id?: string
          og_image_url?: string | null
          r2_original_key?: string | null
          r2_playback_key?: string | null
          r2_media_prefix?: string | null
          r2_thumbnail_key?: string | null
          source_size_bytes?: number | null
          processing_error?: string | null
          processing_worker_id?: string | null
          processing_claimed_at?: string | null
          processing_attempts?: number
          status?: string
          thumbnail_url?: string | null
          title: string
          updated_at?: string
          user_id: string
          views?: number
          visibility?: string
        }
        Update: {
          category?: string
          channel_avatar?: string | null
          channel_name?: string | null
          created_at?: string
          description?: string | null
          discord_announced_at?: string | null
          duration_seconds?: number | null
          id?: string
          og_image_url?: string | null
          r2_original_key?: string | null
          r2_playback_key?: string | null
          r2_media_prefix?: string | null
          r2_thumbnail_key?: string | null
          source_size_bytes?: number | null
          processing_error?: string | null
          processing_worker_id?: string | null
          processing_claimed_at?: string | null
          processing_attempts?: number
          status?: string
          thumbnail_url?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          views?: number
          visibility?: string
        }
        Relationships: []
      }
      subscriber_counts: {
        Row: {
          count: number
          creator_id: string
          updated_at: string
        }
        Insert: {
          count?: number
          creator_id: string
          updated_at?: string
        }
        Update: {
          count?: number
          creator_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          channel_avatar: string | null
          channel_name: string | null
          created_at: string
          creator_id: string
          id: string
          notify: string
          subscriber_id: string
        }
        Insert: {
          channel_avatar?: string | null
          channel_name?: string | null
          created_at?: string
          creator_id: string
          id?: string
          notify?: string
          subscriber_id: string
        }
        Update: {
          channel_avatar?: string | null
          channel_name?: string | null
          created_at?: string
          creator_id?: string
          id?: string
          notify?: string
          subscriber_id?: string
        }
        Relationships: []
      }
      upload_confirmations: {
        Row: {
          accepted_at: string
          text_version: string
          user_id: string
        }
        Insert: {
          accepted_at?: string
          text_version: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          text_version?: string
          user_id?: string
        }
        Relationships: []
      }
      user_activity_days: {
        Row: {
          day: string
          user_id: string
        }
        Insert: {
          day?: string
          user_id: string
        }
        Update: {
          day?: string
          user_id?: string
        }
        Relationships: []
      }
      user_badges: {
        Row: {
          badge: Database["public"]["Enums"]["badge_kind"]
          created_at: string
          granted_by: string | null
          id: string
          user_id: string
        }
        Insert: {
          badge: Database["public"]["Enums"]["badge_kind"]
          created_at?: string
          granted_by?: string | null
          id?: string
          user_id: string
        }
        Update: {
          badge?: Database["public"]["Enums"]["badge_kind"]
          created_at?: string
          granted_by?: string | null
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      verification_events: {
        Row: {
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["verification_event_kind"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["verification_event_kind"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["verification_event_kind"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
      badge_kind: "founder" | "verified"
      notification_type: "comment" | "reply" | "mention" | "new_video"
      report_reason: "spam" | "harmful" | "sexual" | "hateful" | "other"
      report_status: "open" | "reviewed" | "dismissed"
      report_target: "video" | "comment"
      verification_event_kind:
        | "gate_opened"
        | "session_started"
        | "decision_approved"
        | "decision_rejected"
        | "decision_needs_review"
      verification_status:
        | "not_started"
        | "pending"
        | "approved"
        | "rejected"
        | "needs_review"
        | "expired"
        | "identity_banned"
        | "exempt"
      vote_value: "like" | "dislike"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "moderator", "user"],
      badge_kind: ["founder", "verified"],
      notification_type: ["comment", "reply", "mention", "new_video"],
      report_reason: ["spam", "harmful", "sexual", "hateful", "other"],
      report_status: ["open", "reviewed", "dismissed"],
      report_target: ["video", "comment"],
      verification_event_kind: [
        "gate_opened",
        "session_started",
        "decision_approved",
        "decision_rejected",
        "decision_needs_review",
      ],
      verification_status: [
        "not_started",
        "pending",
        "approved",
        "rejected",
        "needs_review",
        "expired",
        "identity_banned",
        "exempt",
      ],
      vote_value: ["like", "dislike"],
    },
  },
} as const
