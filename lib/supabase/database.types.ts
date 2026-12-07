// Types voor het Supabase-schema, in het formaat van `supabase gen types`.
// Opnieuw genereren tegen je project (na `npx supabase login`):
//   npm run db:types
// Domeinen (categorie, frequentie, periode) zijn hier `string`; de strikte
// unions staan in lib/types.ts.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      bills: {
        Row: {
          id: string
          household_id: string
          created_by: string | null
          created_at: string
          updated_at: string
          name: string
          amount: number
          amount_is_estimate: boolean
          via_visa: boolean
          due_date: string
          invoice_date: string | null
          category: string
          structured_ref: string | null
          iban: string | null
          note: string | null
          status: string
          paid_at: string | null
          recurring_id: string | null
          period: string
        }
        Insert: {
          id?: string
          household_id: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
          name: string
          amount: number
          amount_is_estimate?: boolean
          via_visa?: boolean
          due_date: string
          invoice_date?: string | null
          category?: string
          structured_ref?: string | null
          iban?: string | null
          note?: string | null
          status?: string
          paid_at?: string | null
          recurring_id?: string | null
          period?: never
        }
        Update: {
          id?: string
          household_id?: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
          name?: string
          amount?: number
          amount_is_estimate?: boolean
          via_visa?: boolean
          due_date?: string
          invoice_date?: string | null
          category?: string
          structured_ref?: string | null
          iban?: string | null
          note?: string | null
          status?: string
          paid_at?: string | null
          recurring_id?: string | null
          period?: never
        }
        Relationships: [
          {
            foreignKeyName: "bills_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_recurring_id_household_id_fkey"
            columns: ["recurring_id", "household_id"]
            isOneToOne: false
            referencedRelation: "recurring_bills"
            referencedColumns: ["id", "household_id"]
          },
        ]
      }
      bill_categories: {
        Row: {
          id: string
          household_id: string
          name: string
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          household_id: string
          name: string
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: string
          household_id?: string
          name?: string
          sort_order?: number
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bill_categories_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_feeds: {
        Row: {
          id: string
          user_id: string
          household_id: string
          token: string
          created_at: string
          revoked_at: string | null
        }
        Insert: {
          id?: string
          user_id?: string
          household_id: string
          token?: string
          created_at?: string
          revoked_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          household_id?: string
          token?: string
          created_at?: string
          revoked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "calendar_feeds_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      document_folders: {
        Row: {
          id: string
          household_id: string
          created_by: string | null
          created_at: string
          updated_at: string
          parent_id: string | null
          name: string
          kind: string
          is_system: boolean
          sort_order: number
        }
        Insert: {
          id?: string
          household_id: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
          parent_id?: string | null
          name: string
          kind?: string
          is_system?: boolean
          sort_order?: number
        }
        Update: {
          id?: string
          household_id?: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
          parent_id?: string | null
          name?: string
          kind?: string
          is_system?: boolean
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "document_folders_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_folders_parent_id_household_id_fkey"
            columns: ["parent_id", "household_id"]
            isOneToOne: false
            referencedRelation: "document_folders"
            referencedColumns: ["id", "household_id"]
          },
        ]
      }
      documents: {
        Row: {
          id: string
          household_id: string
          created_by: string | null
          created_at: string
          updated_at: string
          title: string
          kind: string
          folder_id: string | null
          document_date: string | null
          valid_until: string | null
          note: string | null
          file_path: string
          file_name: string | null
          mime_type: string | null
          size_bytes: number | null
          bill_id: string | null
          income_id: string | null
        }
        Insert: {
          id?: string
          household_id: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
          title: string
          kind?: string
          folder_id?: string | null
          document_date?: string | null
          valid_until?: string | null
          note?: string | null
          file_path: string
          file_name?: string | null
          mime_type?: string | null
          size_bytes?: number | null
          bill_id?: string | null
          income_id?: string | null
        }
        Update: {
          id?: string
          household_id?: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
          title?: string
          kind?: string
          folder_id?: string | null
          document_date?: string | null
          valid_until?: string | null
          note?: string | null
          file_path?: string
          file_name?: string | null
          mime_type?: string | null
          size_bytes?: number | null
          bill_id?: string | null
          income_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_folder_id_household_id_fkey"
            columns: ["folder_id", "household_id"]
            isOneToOne: false
            referencedRelation: "document_folders"
            referencedColumns: ["id", "household_id"]
          },
          {
            foreignKeyName: "documents_bill_id_household_id_fkey"
            columns: ["bill_id", "household_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id", "household_id"]
          },
          {
            foreignKeyName: "documents_income_id_household_id_fkey"
            columns: ["income_id", "household_id"]
            isOneToOne: false
            referencedRelation: "income"
            referencedColumns: ["id", "household_id"]
          },
        ]
      }
      household_invites: {
        Row: {
          id: string
          household_id: string
          email: string
          role: string
          token: string
          expires_at: string
          accepted_at: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          household_id: string
          email: string
          role?: string
          token?: string
          expires_at?: string
          accepted_at?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          household_id?: string
          email?: string
          role?: string
          token?: string
          expires_at?: string
          accepted_at?: string | null
          created_by?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "household_invites_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      household_members: {
        Row: {
          household_id: string
          user_id: string
          role: string
          joined_at: string
        }
        Insert: {
          household_id: string
          user_id: string
          role?: string
          joined_at?: string
        }
        Update: {
          household_id?: string
          user_id?: string
          role?: string
          joined_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "household_members_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      households: {
        Row: {
          id: string
          name: string
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      income: {
        Row: {
          id: string
          household_id: string
          created_by: string | null
          created_at: string
          updated_at: string
          description: string
          amount: number
          received_on: string
          period: string
          recurring_id: string | null
        }
        Insert: {
          id?: string
          household_id: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
          description: string
          amount: number
          received_on: string
          period?: never
          recurring_id?: string | null
        }
        Update: {
          id?: string
          household_id?: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
          description?: string
          amount?: number
          received_on?: string
          period?: never
          recurring_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "income_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "income_recurring_id_household_id_fkey"
            columns: ["recurring_id", "household_id"]
            isOneToOne: false
            referencedRelation: "recurring_income"
            referencedColumns: ["id", "household_id"]
          },
        ]
      }
      month_settings: {
        Row: {
          id: string
          household_id: string
          created_by: string | null
          created_at: string
          updated_at: string
          period: string
          start_balance: number | null
        }
        Insert: {
          id?: string
          household_id: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
          period: string
          start_balance?: number | null
        }
        Update: {
          id?: string
          household_id?: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
          period?: string
          start_balance?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "month_settings_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          id: string
          display_name: string | null
          locale: string
          timezone: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          display_name?: string | null
          locale?: string
          timezone?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          display_name?: string | null
          locale?: string
          timezone?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          id: string
          user_id: string
          platform: string
          endpoint: string | null
          keys: Json | null
          device_token: string | null
          user_agent: string | null
          last_seen: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          platform?: string
          endpoint?: string | null
          keys?: Json | null
          device_token?: string | null
          user_agent?: string | null
          last_seen?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          platform?: string
          endpoint?: string | null
          keys?: Json | null
          device_token?: string | null
          user_agent?: string | null
          last_seen?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      recurring_bills: {
        Row: {
          id: string
          household_id: string
          created_by: string | null
          created_at: string
          updated_at: string
          name: string
          amount: number
          amount_is_estimate: boolean
          via_visa: boolean
          frequency: string
          day_of_month: number
          category: string
          structured_ref: string | null
          iban: string | null
          note: string | null
          active: boolean
          start_period: string
          end_period: string | null
        }
        Insert: {
          id?: string
          household_id: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
          name: string
          amount: number
          amount_is_estimate?: boolean
          via_visa?: boolean
          frequency?: string
          day_of_month: number
          category?: string
          structured_ref?: string | null
          iban?: string | null
          note?: string | null
          active?: boolean
          start_period: string
          end_period?: string | null
        }
        Update: {
          id?: string
          household_id?: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
          name?: string
          amount?: number
          amount_is_estimate?: boolean
          via_visa?: boolean
          frequency?: string
          day_of_month?: number
          category?: string
          structured_ref?: string | null
          iban?: string | null
          note?: string | null
          active?: boolean
          start_period?: string
          end_period?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recurring_bills_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_income: {
        Row: {
          id: string
          household_id: string
          created_by: string | null
          created_at: string
          updated_at: string
          description: string
          amount: number
          frequency: string
          day_of_month: number
          active: boolean
          start_period: string
          end_period: string | null
        }
        Insert: {
          id?: string
          household_id: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
          description: string
          amount: number
          frequency?: string
          day_of_month: number
          active?: boolean
          start_period: string
          end_period?: string | null
        }
        Update: {
          id?: string
          household_id?: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
          description?: string
          amount?: number
          frequency?: string
          day_of_month?: number
          active?: boolean
          start_period?: string
          end_period?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recurring_income_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      reminder_log: {
        Row: {
          id: string
          bill_id: string
          kind: string
          sent_on: string
          created_at: string
        }
        Insert: {
          id?: string
          bill_id: string
          kind: string
          sent_on: string
          created_at?: string
        }
        Update: {
          id?: string
          bill_id?: string
          kind?: string
          sent_on?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_log_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
        ]
      }
      reminder_settings: {
        Row: {
          user_id: string
          days_before: number
          on_due_day: boolean
          overdue_daily: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id?: string
          days_before?: number
          on_due_day?: boolean
          overdue_daily?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          days_before?: number
          on_due_day?: boolean
          overdue_daily?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      delete_bill_category: { Args: { p_id: string }; Returns: undefined }
      ical_feed: {
        Args: { p_token: string }
        Returns: {
          id: string
          name: string
          amount: number
          due_date: string
          structured_ref: string | null
          is_recurring: boolean
          household_name: string
        }[]
      }
      is_household_member: {
        Args: { hid: string; min_role?: string }
        Returns: boolean
      }
      rename_bill_category: { Args: { p_id: string; p_name: string }; Returns: undefined }
      period_of: { Args: { d: string }; Returns: string }
      random_token: { Args: never; Returns: string }
      shares_household_with: { Args: { other: string }; Returns: boolean }
      try_uuid: { Args: { t: string }; Returns: string }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type PublicSchema = Database["public"]

export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"]
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"]
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"]
