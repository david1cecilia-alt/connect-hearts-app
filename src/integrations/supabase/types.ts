export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17";
  };
  public: {
    Tables: {
      alerts: {
        Row: {
          couple_id: string;
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["alert_kind"];
          read_at: string | null;
          recipient_id: string;
          sender_id: string;
        };
        Insert: {
          couple_id: string;
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["alert_kind"];
          read_at?: string | null;
          recipient_id: string;
          sender_id: string;
        };
        Update: {
          couple_id?: string;
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["alert_kind"];
          read_at?: string | null;
          recipient_id?: string;
          sender_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "alerts_couple_id_fkey";
            columns: ["couple_id"];
            isOneToOne: false;
            referencedRelation: "couples";
            referencedColumns: ["id"];
          },
        ];
      };
      authorized_members: {
        Row: {
          created_at: string;
          display_name: string;
          email: string;
          last_invited_at: string | null;
        };
        Insert: {
          created_at?: string;
          display_name: string;
          email: string;
          last_invited_at?: string | null;
        };
        Update: {
          created_at?: string;
          display_name?: string;
          email?: string;
          last_invited_at?: string | null;
        };
        Relationships: [];
      };
      couple_join_attempts: {
        Row: {
          failed_attempts: number;
          last_attempt_at: string;
          locked_until: string | null;
          user_id: string;
        };
        Insert: {
          failed_attempts?: number;
          last_attempt_at?: string;
          locked_until?: string | null;
          user_id: string;
        };
        Update: {
          failed_attempts?: number;
          last_attempt_at?: string;
          locked_until?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      couple_members: {
        Row: {
          couple_id: string;
          joined_at: string;
          user_id: string;
        };
        Insert: {
          couple_id: string;
          joined_at?: string;
          user_id: string;
        };
        Update: {
          couple_id?: string;
          joined_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "couple_members_couple_id_fkey";
            columns: ["couple_id"];
            isOneToOne: false;
            referencedRelation: "couples";
            referencedColumns: ["id"];
          },
        ];
      };
      couples: {
        Row: {
          created_at: string;
          created_by: string;
          id: string;
          invite_active: boolean;
          invite_code: string;
          invite_expires_at: string;
          name: string;
        };
        Insert: {
          created_at?: string;
          created_by: string;
          id?: string;
          invite_active?: boolean;
          invite_code: string;
          invite_expires_at?: string;
          name?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          id?: string;
          invite_active?: boolean;
          invite_code?: string;
          invite_expires_at?: string;
          name?: string;
        };
        Relationships: [];
      };
      events: {
        Row: {
          couple_id: string;
          created_at: string;
          created_by: string;
          duration_minutes: number | null;
          for_both: boolean;
          id: string;
          notes: string;
          starts_at: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          couple_id: string;
          created_at?: string;
          created_by: string;
          duration_minutes?: number | null;
          for_both?: boolean;
          id?: string;
          notes?: string;
          starts_at: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          couple_id?: string;
          created_at?: string;
          created_by?: string;
          duration_minutes?: number | null;
          for_both?: boolean;
          id?: string;
          notes?: string;
          starts_at?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "events_couple_id_fkey";
            columns: ["couple_id"];
            isOneToOne: false;
            referencedRelation: "couples";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          attachment_url: string | null;
          author_id: string;
          couple_id: string;
          created_at: string;
          id: string;
          read_at: string | null;
          text: string;
        };
        Insert: {
          attachment_url?: string | null;
          author_id: string;
          couple_id: string;
          created_at?: string;
          id?: string;
          read_at?: string | null;
          text: string;
        };
        Update: {
          attachment_url?: string | null;
          author_id?: string;
          couple_id?: string;
          created_at?: string;
          id?: string;
          read_at?: string | null;
          text?: string;
        };
        Relationships: [
          {
            foreignKeyName: "messages_couple_id_fkey";
            columns: ["couple_id"];
            isOneToOne: false;
            referencedRelation: "couples";
            referencedColumns: ["id"];
          },
        ];
      };
      mood_history: {
        Row: {
          couple_id: string;
          created_at: string;
          id: string;
          mood: Database["public"]["Enums"]["mood_id"];
          user_id: string;
        };
        Insert: {
          couple_id: string;
          created_at?: string;
          id?: string;
          mood: Database["public"]["Enums"]["mood_id"];
          user_id: string;
        };
        Update: {
          couple_id?: string;
          created_at?: string;
          id?: string;
          mood?: Database["public"]["Enums"]["mood_id"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "mood_history_couple_id_fkey";
            columns: ["couple_id"];
            isOneToOne: false;
            referencedRelation: "couples";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          character: Database["public"]["Enums"]["character_id"];
          created_at: string;
          display_name: string;
          id: string;
          mood: Database["public"]["Enums"]["mood_id"];
          mood_changed_at: string;
          notifications_enabled: boolean;
          phone: string | null;
          updated_at: string;
          weekly_goal_hours: number | null;
        };
        Insert: {
          character?: Database["public"]["Enums"]["character_id"];
          created_at?: string;
          display_name?: string;
          id: string;
          mood?: Database["public"]["Enums"]["mood_id"];
          mood_changed_at?: string;
          notifications_enabled?: boolean;
          phone?: string | null;
          updated_at?: string;
          weekly_goal_hours?: number | null;
        };
        Update: {
          character?: Database["public"]["Enums"]["character_id"];
          created_at?: string;
          display_name?: string;
          id?: string;
          mood?: Database["public"]["Enums"]["mood_id"];
          mood_changed_at?: string;
          notifications_enabled?: boolean;
          phone?: string | null;
          updated_at?: string;
          weekly_goal_hours?: number | null;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          endpoint: string;
          id: string;
          p256dh: string;
          user_agent: string | null;
          user_id: string;
        };
        Insert: {
          auth: string;
          created_at?: string;
          endpoint: string;
          id?: string;
          p256dh: string;
          user_agent?: string | null;
          user_id: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          endpoint?: string;
          id?: string;
          p256dh?: string;
          user_agent?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      special_dates: {
        Row: {
          couple_id: string;
          created_at: string;
          created_by: string;
          day: number;
          id: string;
          kind: Database["public"]["Enums"]["special_date_kind"];
          month: number;
          title: string;
          year: number | null;
        };
        Insert: {
          couple_id: string;
          created_at?: string;
          created_by: string;
          day: number;
          id?: string;
          kind?: Database["public"]["Enums"]["special_date_kind"];
          month: number;
          title: string;
          year?: number | null;
        };
        Update: {
          couple_id?: string;
          created_at?: string;
          created_by?: string;
          day?: number;
          id?: string;
          kind?: Database["public"]["Enums"]["special_date_kind"];
          month?: number;
          title?: string;
          year?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "special_dates_couple_id_fkey";
            columns: ["couple_id"];
            isOneToOne: false;
            referencedRelation: "couples";
            referencedColumns: ["id"];
          },
        ];
      };
      schedule_items: {
        Row: {
          actual_grade: number | null;
          created_at: string;
          ends_at: string;
          event_id: string | null;
          expected_grade: number | null;
          id: string;
          kind: Database["public"]["Enums"]["schedule_kind"];
          notes: string | null;
          owner_id: string;
          starts_at: string;
          subject_id: string | null;
          term: string | null;
          title: string | null;
          updated_at: string;
          weight: number | null;
        };
        Insert: {
          actual_grade?: number | null;
          created_at?: string;
          event_id?: string | null;
          expected_grade?: number | null;
          ends_at: string;
          id?: string;
          kind: Database["public"]["Enums"]["schedule_kind"];
          notes?: string | null;
          owner_id?: string;
          starts_at: string;
          subject_id?: string | null;
          term?: string | null;
          title?: string | null;
          weight?: number | null;
          updated_at?: string;
        };
        Update: {
          actual_grade?: number | null;
          created_at?: string;
          event_id?: string | null;
          expected_grade?: number | null;
          ends_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["schedule_kind"];
          notes?: string | null;
          owner_id?: string;
          starts_at?: string;
          subject_id?: string | null;
          term?: string | null;
          title?: string | null;
          weight?: number | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      notification_log: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          read_at: string | null;
          tag: string;
          title: string;
          url: string;
          user_id: string;
        };
        Insert: {
          body?: string;
          created_at?: string;
          id?: string;
          read_at?: string | null;
          tag?: string;
          title: string;
          url?: string;
          user_id: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          read_at?: string | null;
          tag?: string;
          title?: string;
          url?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      subject_grades: {
        Row: {
          created_at: string;
          grade: number;
          graded_on: string;
          id: string;
          name: string;
          owner_id: string;
          subject_id: string;
          term: string;
          weight: number | null;
        };
        Insert: {
          created_at?: string;
          grade: number;
          graded_on?: string;
          id?: string;
          name: string;
          owner_id?: string;
          subject_id: string;
          term: string;
          weight?: number | null;
        };
        Update: {
          created_at?: string;
          grade?: number;
          graded_on?: string;
          id?: string;
          name?: string;
          owner_id?: string;
          subject_id?: string;
          term?: string;
          weight?: number | null;
        };
        Relationships: [];
      };
      subjects: {
        Row: {
          color: string | null;
          created_at: string;
          emoji: string | null;
          id: string;
          name: string;
          owner_id: string;
          period_type: string;
        };
        Insert: {
          color?: string | null;
          created_at?: string;
          emoji?: string | null;
          id?: string;
          name: string;
          owner_id?: string;
          period_type?: string;
        };
        Update: {
          color?: string | null;
          created_at?: string;
          emoji?: string | null;
          id?: string;
          name?: string;
          owner_id?: string;
          period_type?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      claim_private_invitation: {
        Args: { _email: string };
        Returns: {
          display_name: string;
        }[];
      };
      create_couple: {
        Args: { _name?: string };
        Returns: {
          couple_id: string;
          invite_code: string;
        }[];
      };
      is_authorized_member: { Args: { _user_id?: string }; Returns: boolean };
      is_couple_member: {
        Args: { _couple_id: string; _user_id?: string };
        Returns: boolean;
      };
      join_couple: { Args: { _invite_code: string }; Returns: string };
      save_push_subscription: {
        Args: {
          _auth: string;
          _endpoint: string;
          _p256dh: string;
          _user_agent?: string;
        };
        Returns: undefined;
      };
      shares_couple: {
        Args: { _other_user_id: string; _user_id?: string };
        Returns: boolean;
      };
    };
    Enums: {
      alert_kind: "need_you";
      character_id: "mimo" | "luma" | "pipo" | "nube" | "tano" | "flora";
      special_date_kind: "birthday" | "anniversary" | "other";
      mood_id: "happy" | "good" | "calm" | "tired" | "sad" | "angry" | "sick" | "love";
      schedule_kind: "study" | "exam" | "practice" | "work" | "personal";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      alert_kind: ["need_you"],
      character_id: ["mimo", "luma", "pipo", "nube", "tano", "flora"],
      special_date_kind: ["birthday", "anniversary", "other"],
      mood_id: ["happy", "good", "calm", "tired", "sad", "angry", "sick", "love"],
      schedule_kind: ["study", "exam", "practice", "work", "personal"],
    },
  },
} as const;
