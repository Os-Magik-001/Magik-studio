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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      agencies: {
        Row: {
          brand: Json
          created_at: string
          domains: string[]
          id: string
          max_running_edits: number
          name: string
          paused_at: string | null
          slug: string
          sound_sets: string[]
          updated_at: string
        }
        Insert: {
          brand?: Json
          created_at?: string
          domains?: string[]
          id?: string
          max_running_edits?: number
          name: string
          paused_at?: string | null
          slug: string
          sound_sets?: string[]
          updated_at?: string
        }
        Update: {
          brand?: Json
          created_at?: string
          domains?: string[]
          id?: string
          max_running_edits?: number
          name?: string
          paused_at?: string | null
          slug?: string
          sound_sets?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      agent_runs: {
        Row: {
          agency_id: string
          agent: string
          attempts: number
          client_id: string
          created_at: string
          error: string | null
          finished_at: string | null
          id: string
          input: Json
          output: Json | null
          progress: string | null
          requested_by: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["agent_status"]
          video_id: string | null
        }
        Insert: {
          agency_id?: string
          agent: string
          attempts?: number
          client_id: string
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          input?: Json
          output?: Json | null
          progress?: string | null
          requested_by?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["agent_status"]
          video_id?: string | null
        }
        Update: {
          agency_id?: string
          agent?: string
          attempts?: number
          client_id?: string
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          input?: Json
          output?: Json | null
          progress?: string | null
          requested_by?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["agent_status"]
          video_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agent_runs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_runs_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_runs_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_accounts: {
        Row: {
          active: boolean
          agency_id: string
          client_id: string | null
          connection_id: string
          created_at: string
          details: Json
          external_id: string
          followers: number | null
          handle: string | null
          id: string
          kind: string
          name: string
          picture_url: string | null
          sync_error: string | null
          sync_started_at: string | null
          synced_at: string | null
          timezone: string
          url: string | null
        }
        Insert: {
          active?: boolean
          agency_id?: string
          client_id?: string | null
          connection_id: string
          created_at?: string
          details?: Json
          external_id: string
          followers?: number | null
          handle?: string | null
          id?: string
          kind: string
          name: string
          picture_url?: string | null
          sync_error?: string | null
          sync_started_at?: string | null
          synced_at?: string | null
          timezone?: string
          url?: string | null
        }
        Update: {
          active?: boolean
          agency_id?: string
          client_id?: string | null
          connection_id?: string
          created_at?: string
          details?: Json
          external_id?: string
          followers?: number | null
          handle?: string | null
          id?: string
          kind?: string
          name?: string
          picture_url?: string | null
          sync_error?: string | null
          sync_started_at?: string | null
          synced_at?: string | null
          timezone?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "analytics_accounts_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analytics_accounts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analytics_accounts_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "analytics_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_apps: {
        Row: {
          agency_id: string
          google_client_id: string | null
          google_secret: string | null
          meta_app_id: string | null
          meta_config_id: string | null
          meta_secret: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          agency_id?: string
          google_client_id?: string | null
          google_secret?: string | null
          meta_app_id?: string | null
          meta_config_id?: string | null
          meta_secret?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          agency_id?: string
          google_client_id?: string | null
          google_secret?: string | null
          meta_app_id?: string | null
          meta_config_id?: string | null
          meta_secret?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "analytics_apps_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: true
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analytics_apps_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_breakdowns: {
        Row: {
          account_id: string
          agency_id: string
          key: string
          rows: Json
          updated_at: string
        }
        Insert: {
          account_id: string
          agency_id?: string
          key: string
          rows?: Json
          updated_at?: string
        }
        Update: {
          account_id?: string
          agency_id?: string
          key?: string
          rows?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "analytics_breakdowns_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "analytics_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analytics_breakdowns_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_connections: {
        Row: {
          agency_id: string
          client_id: string | null
          connected_by: string | null
          created_at: string
          error: string | null
          expires_at: string | null
          external_id: string
          id: string
          label: string
          provider: string
          scopes: string[]
          secrets: string | null
          status: string
          updated_at: string
        }
        Insert: {
          agency_id?: string
          client_id?: string | null
          connected_by?: string | null
          created_at?: string
          error?: string | null
          expires_at?: string | null
          external_id: string
          id?: string
          label?: string
          provider: string
          scopes?: string[]
          secrets?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          agency_id?: string
          client_id?: string | null
          connected_by?: string | null
          created_at?: string
          error?: string | null
          expires_at?: string | null
          external_id?: string
          id?: string
          label?: string
          provider?: string
          scopes?: string[]
          secrets?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "analytics_connections_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analytics_connections_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analytics_connections_connected_by_fkey"
            columns: ["connected_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_days: {
        Row: {
          account_id: string
          agency_id: string
          day: string
          metrics: Json
        }
        Insert: {
          account_id: string
          agency_id?: string
          day: string
          metrics?: Json
        }
        Update: {
          account_id?: string
          agency_id?: string
          day?: string
          metrics?: Json
        }
        Relationships: [
          {
            foreignKeyName: "analytics_days_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "analytics_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analytics_days_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_posts: {
        Row: {
          account_id: string
          agency_id: string
          caption: string | null
          external_id: string
          history: Json
          id: string
          kind: string
          metrics: Json
          picture_path: string | null
          posted_at: string
          seconds: number | null
          thumbnail_url: string | null
          updated_at: string
          url: string | null
        }
        Insert: {
          account_id: string
          agency_id?: string
          caption?: string | null
          external_id: string
          history?: Json
          id?: string
          kind: string
          metrics?: Json
          picture_path?: string | null
          posted_at: string
          seconds?: number | null
          thumbnail_url?: string | null
          updated_at?: string
          url?: string | null
        }
        Update: {
          account_id?: string
          agency_id?: string
          caption?: string | null
          external_id?: string
          history?: Json
          id?: string
          kind?: string
          metrics?: Json
          picture_path?: string | null
          posted_at?: string
          seconds?: number | null
          thumbnail_url?: string | null
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "analytics_posts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "analytics_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analytics_posts_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_kits: {
        Row: {
          agency_id: string
          client_id: string
          colors: string[]
          edit_style: string
          fonts: string[]
          graphics: string
          logo_path: string | null
          logo_source: string | null
          logo_spec: Json | null
          music_mood: string | null
          style_rules: string | null
          typography: Json | null
          updated_at: string
        }
        Insert: {
          agency_id?: string
          client_id: string
          colors?: string[]
          edit_style?: string
          fonts?: string[]
          graphics?: string
          logo_path?: string | null
          logo_source?: string | null
          logo_spec?: Json | null
          music_mood?: string | null
          style_rules?: string | null
          typography?: Json | null
          updated_at?: string
        }
        Update: {
          agency_id?: string
          client_id?: string
          colors?: string[]
          edit_style?: string
          fonts?: string[]
          graphics?: string
          logo_path?: string | null
          logo_source?: string | null
          logo_spec?: Json | null
          music_mood?: string | null
          style_rules?: string | null
          typography?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_kits_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_questionnaires: {
        Row: {
          agency_id: string
          answers: Json
          client_id: string
          submitted_by: string | null
          updated_at: string
        }
        Insert: {
          agency_id?: string
          answers?: Json
          client_id: string
          submitted_by?: string | null
          updated_at?: string
        }
        Update: {
          agency_id?: string
          answers?: Json
          client_id?: string
          submitted_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_questionnaires_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_questionnaires_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_strategies: {
        Row: {
          agency_id: string
          audience: string | null
          business: string | null
          charte: Json
          client_id: string
          error: string | null
          keywords: string[]
          needs: string[]
          niche: string | null
          pillars: Json
          reference_accounts: string[]
          status: Database["public"]["Enums"]["agent_status"]
          updated_at: string
        }
        Insert: {
          agency_id?: string
          audience?: string | null
          business?: string | null
          charte?: Json
          client_id: string
          error?: string | null
          keywords?: string[]
          needs?: string[]
          niche?: string | null
          pillars?: Json
          reference_accounts?: string[]
          status?: Database["public"]["Enums"]["agent_status"]
          updated_at?: string
        }
        Update: {
          agency_id?: string
          audience?: string | null
          business?: string | null
          charte?: Json
          client_id?: string
          error?: string | null
          keywords?: string[]
          needs?: string[]
          niche?: string | null
          pillars?: Json
          reference_accounts?: string[]
          status?: Database["public"]["Enums"]["agent_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_strategies_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_attendees: {
        Row: {
          agency_id: string
          event_id: string
          user_id: string
        }
        Insert: {
          agency_id?: string
          event_id: string
          user_id: string
        }
        Update: {
          agency_id?: string
          event_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_attendees_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "calendar_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_attendees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_events: {
        Row: {
          agency_id: string
          all_day: boolean
          client_id: string | null
          color: string
          created_at: string
          description: string | null
          ends_at: string
          id: string
          lead_id: string | null
          location: string | null
          owner_id: string
          starts_at: string
          title: string
          updated_at: string
          video_id: string | null
        }
        Insert: {
          agency_id?: string
          all_day?: boolean
          client_id?: string | null
          color?: string
          created_at?: string
          description?: string | null
          ends_at: string
          id?: string
          lead_id?: string | null
          location?: string | null
          owner_id: string
          starts_at: string
          title: string
          updated_at?: string
          video_id?: string | null
        }
        Update: {
          agency_id?: string
          all_day?: boolean
          client_id?: string | null
          color?: string
          created_at?: string
          description?: string | null
          ends_at?: string
          id?: string
          lead_id?: string | null
          location?: string | null
          owner_id?: string
          starts_at?: string
          title?: string
          updated_at?: string
          video_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "calendar_events_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_events_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_events_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_events_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_events_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_feeds: {
        Row: {
          agency_id: string
          created_at: string
          nonce: string
          user_id: string
        }
        Insert: {
          agency_id?: string
          created_at?: string
          nonce: string
          user_id: string
        }
        Update: {
          agency_id?: string
          created_at?: string
          nonce?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_feeds_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_google: {
        Row: {
          agency_id: string
          calendar_id: string | null
          created_at: string
          email: string | null
          error: string | null
          google_sub: string
          scopes: string[]
          secrets: string
          show_google: boolean
          synced_at: string | null
          user_id: string
        }
        Insert: {
          agency_id?: string
          calendar_id?: string | null
          created_at?: string
          email?: string | null
          error?: string | null
          google_sub: string
          scopes?: string[]
          secrets: string
          show_google?: boolean
          synced_at?: string | null
          user_id: string
        }
        Update: {
          agency_id?: string
          calendar_id?: string | null
          created_at?: string
          email?: string | null
          error?: string | null
          google_sub?: string
          scopes?: string[]
          secrets?: string
          show_google?: boolean
          synced_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_google_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_google_items: {
        Row: {
          agency_id: string
          digest: string
          google_id: string
          item: string
          starts_at: string
          user_id: string
        }
        Insert: {
          agency_id?: string
          digest: string
          google_id: string
          item: string
          starts_at: string
          user_id: string
        }
        Update: {
          agency_id?: string
          digest?: string
          google_id?: string
          item?: string
          starts_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_google_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "calendar_google"
            referencedColumns: ["user_id"]
          },
        ]
      }
      call_lines: {
        Row: {
          agency_id: string
          id: string
          phone_call_id: string
          said: string
          said_at: string
          seq: number
          track: string
        }
        Insert: {
          agency_id?: string
          id?: string
          phone_call_id: string
          said: string
          said_at?: string
          seq: number
          track: string
        }
        Update: {
          agency_id?: string
          id?: string
          phone_call_id?: string
          said?: string
          said_at?: string
          seq?: number
          track?: string
        }
        Relationships: [
          {
            foreignKeyName: "call_lines_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "call_lines_phone_call_id_fkey"
            columns: ["phone_call_id"]
            isOneToOne: false
            referencedRelation: "phone_calls"
            referencedColumns: ["id"]
          },
        ]
      }
      card_charges: {
        Row: {
          agency_id: string
          amount_cents: number
          client_id: string
          created_at: string
          currency: string
          customer_id: string
          done_at: string | null
          id: string
          intent_id: string | null
          invoice_id: string
          live: boolean
          payment_method_id: string | null
          problem: string | null
          session_id: string | null
          started_by: string | null
          status: string
          way: string
        }
        Insert: {
          agency_id?: string
          amount_cents: number
          client_id: string
          created_at?: string
          currency: string
          customer_id: string
          done_at?: string | null
          id?: string
          intent_id?: string | null
          invoice_id: string
          live: boolean
          payment_method_id?: string | null
          problem?: string | null
          session_id?: string | null
          started_by?: string | null
          status?: string
          way: string
        }
        Update: {
          agency_id?: string
          amount_cents?: number
          client_id?: string
          created_at?: string
          currency?: string
          customer_id?: string
          done_at?: string | null
          id?: string
          intent_id?: string | null
          invoice_id?: string
          live?: boolean
          payment_method_id?: string | null
          problem?: string | null
          session_id?: string | null
          started_by?: string | null
          status?: string
          way?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_charges_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_charges_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_charges_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_charges_started_by_fkey"
            columns: ["started_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_cards: {
        Row: {
          added_at: string | null
          agency_id: string
          agreed_at: string | null
          agreed_by: string | null
          agreed_ip: string | null
          agreed_name: string | null
          agreed_text: string | null
          asked_at: string | null
          brand: string | null
          client_id: string
          created_at: string
          customer_id: string | null
          exp_month: number | null
          exp_year: number | null
          last4: string | null
          live: boolean
          monthly: boolean
          monthly_cents: number | null
          monthly_day: number | null
          monthly_pack_id: string | null
          next_on: string | null
          payment_method_id: string | null
          updated_at: string
        }
        Insert: {
          added_at?: string | null
          agency_id?: string
          agreed_at?: string | null
          agreed_by?: string | null
          agreed_ip?: string | null
          agreed_name?: string | null
          agreed_text?: string | null
          asked_at?: string | null
          brand?: string | null
          client_id: string
          created_at?: string
          customer_id?: string | null
          exp_month?: number | null
          exp_year?: number | null
          last4?: string | null
          live: boolean
          monthly?: boolean
          monthly_cents?: number | null
          monthly_day?: number | null
          monthly_pack_id?: string | null
          next_on?: string | null
          payment_method_id?: string | null
          updated_at?: string
        }
        Update: {
          added_at?: string | null
          agency_id?: string
          agreed_at?: string | null
          agreed_by?: string | null
          agreed_ip?: string | null
          agreed_name?: string | null
          agreed_text?: string | null
          asked_at?: string | null
          brand?: string | null
          client_id?: string
          created_at?: string
          customer_id?: string | null
          exp_month?: number | null
          exp_year?: number | null
          last4?: string | null
          live?: boolean
          monthly?: boolean
          monthly_cents?: number | null
          monthly_day?: number | null
          monthly_pack_id?: string | null
          next_on?: string | null
          payment_method_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_cards_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_cards_agreed_by_fkey"
            columns: ["agreed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_cards_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_cards_monthly_pack_id_fkey"
            columns: ["monthly_pack_id"]
            isOneToOne: false
            referencedRelation: "packs"
            referencedColumns: ["id"]
          },
        ]
      }
      client_inspirations: {
        Row: {
          agency_id: string
          client_id: string
          created_at: string
          created_by: string | null
          handle: string | null
          id: string
          kind: string
          name: string | null
          note: string | null
          picture_url: string | null
          platform: string
          position: number
          thumbnail_url: string | null
          title: string | null
          url: string
        }
        Insert: {
          agency_id?: string
          client_id: string
          created_at?: string
          created_by?: string | null
          handle?: string | null
          id?: string
          kind: string
          name?: string | null
          note?: string | null
          picture_url?: string | null
          platform: string
          position?: number
          thumbnail_url?: string | null
          title?: string | null
          url: string
        }
        Update: {
          agency_id?: string
          client_id?: string
          created_at?: string
          created_by?: string | null
          handle?: string | null
          id?: string
          kind?: string
          name?: string | null
          note?: string | null
          picture_url?: string | null
          platform?: string
          position?: number
          thumbnail_url?: string | null
          title?: string | null
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_inspirations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_inspirations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_invites: {
        Row: {
          agency_id: string
          client_id: string
          created_at: string
          created_by: string | null
          email: string | null
          expires_at: string
          id: string
          opened_at: string | null
          revoked_at: string | null
          sent_at: string | null
          sent_via: string | null
          token_hash: string
          used_at: string | null
          used_by: string | null
        }
        Insert: {
          agency_id?: string
          client_id: string
          created_at?: string
          created_by?: string | null
          email?: string | null
          expires_at: string
          id?: string
          opened_at?: string | null
          revoked_at?: string | null
          sent_at?: string | null
          sent_via?: string | null
          token_hash: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          agency_id?: string
          client_id?: string
          created_at?: string
          created_by?: string | null
          email?: string | null
          expires_at?: string
          id?: string
          opened_at?: string | null
          revoked_at?: string | null
          sent_at?: string | null
          sent_via?: string | null
          token_hash?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_invites_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_invites_used_by_fkey"
            columns: ["used_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_logos: {
        Row: {
          agency_id: string
          asked_by: string | null
          client_id: string
          finished_at: string | null
          idea: string
          spec: Json | null
          started_at: string
          status: string
        }
        Insert: {
          agency_id?: string
          asked_by?: string | null
          client_id: string
          finished_at?: string | null
          idea: string
          spec?: Json | null
          started_at?: string
          status?: string
        }
        Update: {
          agency_id?: string
          asked_by?: string | null
          client_id?: string
          finished_at?: string | null
          idea?: string
          spec?: Json | null
          started_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_logos_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_logos_asked_by_fkey"
            columns: ["asked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_logos_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_team: {
        Row: {
          agency_id: string
          client_id: string
          user_id: string
        }
        Insert: {
          agency_id?: string
          client_id: string
          user_id: string
        }
        Update: {
          agency_id?: string
          client_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_team_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_team_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          address: string | null
          agency_id: string
          contact_name: string | null
          created_at: string
          email: string | null
          from_agency_id: string | null
          given_at: string | null
          id: string
          instagram: string | null
          language: string
          name: string
          notes: string | null
          pack_id: string | null
          phone: string | null
          picture_asked_at: string | null
          picture_at: string | null
          picture_handle: string | null
          revision_limit: number
          seller_id: string | null
          site_admin_url: string | null
          site_status: string
          site_url: string | null
          website: string | null
        }
        Insert: {
          address?: string | null
          agency_id?: string
          contact_name?: string | null
          created_at?: string
          email?: string | null
          from_agency_id?: string | null
          given_at?: string | null
          id?: string
          instagram?: string | null
          language?: string
          name: string
          notes?: string | null
          pack_id?: string | null
          phone?: string | null
          picture_asked_at?: string | null
          picture_at?: string | null
          picture_handle?: string | null
          revision_limit?: number
          seller_id?: string | null
          site_admin_url?: string | null
          site_status?: string
          site_url?: string | null
          website?: string | null
        }
        Update: {
          address?: string | null
          agency_id?: string
          contact_name?: string | null
          created_at?: string
          email?: string | null
          from_agency_id?: string | null
          given_at?: string | null
          id?: string
          instagram?: string | null
          language?: string
          name?: string
          notes?: string | null
          pack_id?: string | null
          phone?: string | null
          picture_asked_at?: string | null
          picture_at?: string | null
          picture_handle?: string | null
          revision_limit?: number
          seller_id?: string | null
          site_admin_url?: string | null
          site_status?: string
          site_url?: string | null
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clients_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_from_agency_id_fkey"
            columns: ["from_agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "packs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clip_projects: {
        Row: {
          agency_id: string
          attempts: number
          client_id: string | null
          created_at: string
          created_by: string | null
          detail: string | null
          error: string | null
          finished_at: string | null
          found: number | null
          id: string
          left_out: Json
          progress: number
          settings: Json
          started_at: string | null
          status: string
          step: string
          title: string
          updated_at: string
        }
        Insert: {
          agency_id?: string
          attempts?: number
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          detail?: string | null
          error?: string | null
          finished_at?: string | null
          found?: number | null
          id?: string
          left_out?: Json
          progress?: number
          settings?: Json
          started_at?: string | null
          status?: string
          step?: string
          title: string
          updated_at?: string
        }
        Update: {
          agency_id?: string
          attempts?: number
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          detail?: string | null
          error?: string | null
          finished_at?: string | null
          found?: number | null
          id?: string
          left_out?: Json
          progress?: number
          settings?: Json
          started_at?: string | null
          status?: string
          step?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clip_projects_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clip_projects_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clip_projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clip_sources: {
        Row: {
          agency_id: string
          created_at: string
          drive_file_id: string | null
          error: string | null
          height: number | null
          id: string
          kind: string
          language: string | null
          name: string
          position: number
          project_id: string
          seconds: number | null
          status: string
          storage_path: string | null
          talk: Json | null
          url: string | null
          width: number | null
        }
        Insert: {
          agency_id?: string
          created_at?: string
          drive_file_id?: string | null
          error?: string | null
          height?: number | null
          id?: string
          kind: string
          language?: string | null
          name?: string
          position?: number
          project_id: string
          seconds?: number | null
          status?: string
          storage_path?: string | null
          talk?: Json | null
          url?: string | null
          width?: number | null
        }
        Update: {
          agency_id?: string
          created_at?: string
          drive_file_id?: string | null
          error?: string | null
          height?: number | null
          id?: string
          kind?: string
          language?: string | null
          name?: string
          position?: number
          project_id?: string
          seconds?: number | null
          status?: string
          storage_path?: string | null
          talk?: Json | null
          url?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "clip_sources_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clip_sources_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "clip_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      clips: {
        Row: {
          agency_id: string
          attempts: number
          created_at: string
          cut: Json
          decided_at: string | null
          decided_by: string | null
          decision: string
          error: string | null
          file_path: string | null
          fixes: Json
          hashtags: string[]
          id: string
          made: number
          notes: string[]
          number: number
          post: string
          poster_path: string | null
          preview_path: string | null
          project_id: string
          seconds: number | null
          sent_made: number | null
          size_bytes: number | null
          source_id: string
          started_at: string | null
          status: string
          title: string | null
          title_accent: string | null
          updated_at: string
          version: number
          video_id: string | null
          wanted_at: string | null
          why: string
        }
        Insert: {
          agency_id?: string
          attempts?: number
          created_at?: string
          cut?: Json
          decided_at?: string | null
          decided_by?: string | null
          decision?: string
          error?: string | null
          file_path?: string | null
          fixes?: Json
          hashtags?: string[]
          id?: string
          made?: number
          notes?: string[]
          number: number
          post?: string
          poster_path?: string | null
          preview_path?: string | null
          project_id: string
          seconds?: number | null
          sent_made?: number | null
          size_bytes?: number | null
          source_id: string
          started_at?: string | null
          status?: string
          title?: string | null
          title_accent?: string | null
          updated_at?: string
          version?: number
          video_id?: string | null
          wanted_at?: string | null
          why?: string
        }
        Update: {
          agency_id?: string
          attempts?: number
          created_at?: string
          cut?: Json
          decided_at?: string | null
          decided_by?: string | null
          decision?: string
          error?: string | null
          file_path?: string | null
          fixes?: Json
          hashtags?: string[]
          id?: string
          made?: number
          notes?: string[]
          number?: number
          post?: string
          poster_path?: string | null
          preview_path?: string | null
          project_id?: string
          seconds?: number | null
          sent_made?: number | null
          size_bytes?: number | null
          source_id?: string
          started_at?: string | null
          status?: string
          title?: string | null
          title_accent?: string | null
          updated_at?: string
          version?: number
          video_id?: string | null
          wanted_at?: string | null
          why?: string
        }
        Relationships: [
          {
            foreignKeyName: "clips_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clips_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clips_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "clip_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clips_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "clip_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clips_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          agency_id: string
          author_id: string | null
          body: string
          created_at: string
          drawing: Json | null
          id: string
          internal: boolean
          parent_id: string | null
          resolved: boolean
          timecode_ms: number | null
          version_id: string
        }
        Insert: {
          agency_id?: string
          author_id?: string | null
          body: string
          created_at?: string
          drawing?: Json | null
          id?: string
          internal?: boolean
          parent_id?: string | null
          resolved?: boolean
          timecode_ms?: number | null
          version_id: string
        }
        Update: {
          agency_id?: string
          author_id?: string | null
          body?: string
          created_at?: string
          drawing?: Json | null
          id?: string
          internal?: boolean
          parent_id?: string | null
          resolved?: boolean
          timecode_ms?: number | null
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "versions"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          agency_id: string
          client_id: string
          created_at: string
          created_by: string | null
          file_name: string
          id: string
          signed_at: string | null
          signed_by: string | null
          signed_ip: string | null
          signed_name: string | null
          signed_outside: boolean
          status: string
          storage_path: string
        }
        Insert: {
          agency_id?: string
          client_id: string
          created_at?: string
          created_by?: string | null
          file_name: string
          id?: string
          signed_at?: string | null
          signed_by?: string | null
          signed_ip?: string | null
          signed_name?: string | null
          signed_outside?: boolean
          status?: string
          storage_path: string
        }
        Update: {
          agency_id?: string
          client_id?: string
          created_at?: string
          created_by?: string | null
          file_name?: string
          id?: string
          signed_at?: string | null
          signed_by?: string | null
          signed_ip?: string | null
          signed_name?: string | null
          signed_outside?: boolean
          status?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "contracts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_signed_by_fkey"
            columns: ["signed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_ledger: {
        Row: {
          agency_id: string
          amount: number
          created_at: string
          created_by: string | null
          id: string
          reason: string
          referral_id: string | null
          user_id: string
        }
        Insert: {
          agency_id?: string
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          reason: string
          referral_id?: string | null
          user_id: string
        }
        Update: {
          agency_id?: string
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          reason?: string
          referral_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_ledger_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_ledger_referral_id_fkey"
            columns: ["referral_id"]
            isOneToOne: false
            referencedRelation: "referrals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      edit_jobs: {
        Row: {
          agency_id: string
          attempts: number
          base_version_id: string | null
          created_at: string
          error: string | null
          finished_at: string | null
          id: string
          instructions: string | null
          progress: string | null
          requested_by: string | null
          restyle: boolean
          result_version_id: string | null
          source: Database["public"]["Enums"]["edit_job_source"]
          started_at: string | null
          status: Database["public"]["Enums"]["edit_job_status"]
          video_id: string
        }
        Insert: {
          agency_id?: string
          attempts?: number
          base_version_id?: string | null
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          instructions?: string | null
          progress?: string | null
          requested_by?: string | null
          restyle?: boolean
          result_version_id?: string | null
          source: Database["public"]["Enums"]["edit_job_source"]
          started_at?: string | null
          status?: Database["public"]["Enums"]["edit_job_status"]
          video_id: string
        }
        Update: {
          agency_id?: string
          attempts?: number
          base_version_id?: string | null
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          instructions?: string | null
          progress?: string | null
          requested_by?: string | null
          restyle?: boolean
          result_version_id?: string | null
          source?: Database["public"]["Enums"]["edit_job_source"]
          started_at?: string | null
          status?: Database["public"]["Enums"]["edit_job_status"]
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "edit_jobs_base_version_id_fkey"
            columns: ["base_version_id"]
            isOneToOne: false
            referencedRelation: "versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "edit_jobs_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "edit_jobs_result_version_id_fkey"
            columns: ["result_version_id"]
            isOneToOne: false
            referencedRelation: "versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "edit_jobs_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      film_sessions: {
        Row: {
          agency_id: string
          client_id: string | null
          created_at: string
          created_by: string | null
          finished_at: string | null
          id: string
          plan: Json
          status: string
          title: string
          video_id: string | null
        }
        Insert: {
          agency_id?: string
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          finished_at?: string | null
          id?: string
          plan: Json
          status?: string
          title: string
          video_id?: string | null
        }
        Update: {
          agency_id?: string
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          finished_at?: string | null
          id?: string
          plan?: Json
          status?: string
          title?: string
          video_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "film_sessions_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "film_sessions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "film_sessions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "film_sessions_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      film_takes: {
        Row: {
          agency_id: string
          badge: string
          content_type: string | null
          created_at: string
          file_name: string | null
          filmed_by: string | null
          findings: Json
          good: boolean
          id: string
          note: string | null
          number: number
          seconds: number | null
          session_id: string
          shot_id: string
          size_bytes: number | null
          storage_path: string | null
          thumb: string | null
          uploaded: boolean
        }
        Insert: {
          agency_id?: string
          badge?: string
          content_type?: string | null
          created_at?: string
          file_name?: string | null
          filmed_by?: string | null
          findings?: Json
          good: boolean
          id?: string
          note?: string | null
          number: number
          seconds?: number | null
          session_id: string
          shot_id: string
          size_bytes?: number | null
          storage_path?: string | null
          thumb?: string | null
          uploaded?: boolean
        }
        Update: {
          agency_id?: string
          badge?: string
          content_type?: string | null
          created_at?: string
          file_name?: string | null
          filmed_by?: string | null
          findings?: Json
          good?: boolean
          id?: string
          note?: string | null
          number?: number
          seconds?: number | null
          session_id?: string
          shot_id?: string
          size_bytes?: number | null
          storage_path?: string | null
          thumb?: string | null
          uploaded?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "film_takes_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "film_takes_filmed_by_fkey"
            columns: ["filmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "film_takes_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "film_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      footage: {
        Row: {
          agency_id: string
          content_type: string | null
          created_at: string
          drive_file_id: string | null
          drive_url: string | null
          file_name: string
          id: string
          size_bytes: number | null
          source: Database["public"]["Enums"]["footage_source"]
          storage_path: string | null
          uploaded_by: string | null
          video_id: string
        }
        Insert: {
          agency_id?: string
          content_type?: string | null
          created_at?: string
          drive_file_id?: string | null
          drive_url?: string | null
          file_name: string
          id?: string
          size_bytes?: number | null
          source?: Database["public"]["Enums"]["footage_source"]
          storage_path?: string | null
          uploaded_by?: string | null
          video_id: string
        }
        Update: {
          agency_id?: string
          content_type?: string | null
          created_at?: string
          drive_file_id?: string | null
          drive_url?: string | null
          file_name?: string
          id?: string
          size_bytes?: number | null
          source?: Database["public"]["Enums"]["footage_source"]
          storage_path?: string | null
          uploaded_by?: string | null
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "footage_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "footage_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      franchise_lines: {
        Row: {
          agency_id: string
          amount_cents: number
          client: string
          id: string
          invoice_id: string | null
          number: string
          paid_on: string
          statement_id: string
        }
        Insert: {
          agency_id: string
          amount_cents: number
          client: string
          id?: string
          invoice_id?: string | null
          number: string
          paid_on: string
          statement_id: string
        }
        Update: {
          agency_id?: string
          amount_cents?: number
          client?: string
          id?: string
          invoice_id?: string | null
          number?: string
          paid_on?: string
          statement_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "franchise_lines_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "franchises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "franchise_lines_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "franchise_lines_statement_id_fkey"
            columns: ["statement_id"]
            isOneToOne: false
            referencedRelation: "franchise_statements"
            referencedColumns: ["id"]
          },
        ]
      }
      franchise_statements: {
        Row: {
          agency_id: string
          created_at: string
          currency: string
          due_on: string
          id: string
          month: string
          paid_at: string | null
          received_cents: number
          sent_at: string | null
          share: number
          share_cents: number
          taxes: Json
          total_cents: number
        }
        Insert: {
          agency_id: string
          created_at?: string
          currency: string
          due_on: string
          id?: string
          month: string
          paid_at?: string | null
          received_cents: number
          sent_at?: string | null
          share: number
          share_cents: number
          taxes?: Json
          total_cents: number
        }
        Update: {
          agency_id?: string
          created_at?: string
          currency?: string
          due_on?: string
          id?: string
          month?: string
          paid_at?: string | null
          received_cents?: number
          sent_at?: string | null
          share?: number
          share_cents?: number
          taxes?: Json
          total_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "franchise_statements_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "franchises"
            referencedColumns: ["id"]
          },
        ]
      }
      franchises: {
        Row: {
          agency_id: string
          city: string | null
          contact_name: string | null
          contract_name: string | null
          contract_path: string | null
          created_at: string
          created_by: string | null
          email: string | null
          ended_on: string | null
          language: string
          launched_at: string | null
          link_expires_at: string | null
          link_hash: string | null
          link_opened_at: string | null
          link_sent_at: string | null
          link_used_at: string | null
          notes: string | null
          online_at: string | null
          payments_skipped_at: string | null
          phone: string | null
          share: number
          signed_at: string | null
          signed_by: string | null
          signed_ip: string | null
          signed_name: string | null
          signed_outside: boolean
          starts_on: string | null
          status: string
          team_skipped_at: string | null
          updated_at: string
        }
        Insert: {
          agency_id: string
          city?: string | null
          contact_name?: string | null
          contract_name?: string | null
          contract_path?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          ended_on?: string | null
          language?: string
          launched_at?: string | null
          link_expires_at?: string | null
          link_hash?: string | null
          link_opened_at?: string | null
          link_sent_at?: string | null
          link_used_at?: string | null
          notes?: string | null
          online_at?: string | null
          payments_skipped_at?: string | null
          phone?: string | null
          share?: number
          signed_at?: string | null
          signed_by?: string | null
          signed_ip?: string | null
          signed_name?: string | null
          signed_outside?: boolean
          starts_on?: string | null
          status?: string
          team_skipped_at?: string | null
          updated_at?: string
        }
        Update: {
          agency_id?: string
          city?: string | null
          contact_name?: string | null
          contract_name?: string | null
          contract_path?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          ended_on?: string | null
          language?: string
          launched_at?: string | null
          link_expires_at?: string | null
          link_hash?: string | null
          link_opened_at?: string | null
          link_sent_at?: string | null
          link_used_at?: string | null
          notes?: string | null
          online_at?: string | null
          payments_skipped_at?: string | null
          phone?: string | null
          share?: number
          signed_at?: string | null
          signed_by?: string | null
          signed_ip?: string | null
          signed_name?: string | null
          signed_outside?: boolean
          starts_on?: string | null
          status?: string
          team_skipped_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "franchises_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: true
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "franchises_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "franchises_signed_by_fkey"
            columns: ["signed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      help_requests: {
        Row: {
          agency_id: string
          body: string
          created_at: string
          id: string
          page: string | null
          status: string
          topic: string
          user_id: string | null
        }
        Insert: {
          agency_id?: string
          body: string
          created_at?: string
          id?: string
          page?: string | null
          status?: string
          topic?: string
          user_id?: string | null
        }
        Update: {
          agency_id?: string
          body?: string
          created_at?: string
          id?: string
          page?: string | null
          status?: string
          topic?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "help_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          agency_id: string
          bill_to: Json
          client_id: string
          created_at: string
          created_by: string | null
          currency: string
          due_on: string | null
          id: string
          issued_on: string
          issuer: Json
          language: string
          lines: Json
          notes: string | null
          number: string
          pack_id: string | null
          paid_at: string | null
          period_on: string | null
          sent_at: string | null
          status: string
          subtotal_cents: number
          taxes: Json
          total_cents: number
          written_by_claude: boolean
        }
        Insert: {
          agency_id?: string
          bill_to?: Json
          client_id: string
          created_at?: string
          created_by?: string | null
          currency?: string
          due_on?: string | null
          id?: string
          issued_on?: string
          issuer?: Json
          language?: string
          lines?: Json
          notes?: string | null
          number: string
          pack_id?: string | null
          paid_at?: string | null
          period_on?: string | null
          sent_at?: string | null
          status?: string
          subtotal_cents?: number
          taxes?: Json
          total_cents?: number
          written_by_claude?: boolean
        }
        Update: {
          agency_id?: string
          bill_to?: Json
          client_id?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          due_on?: string | null
          id?: string
          issued_on?: string
          issuer?: Json
          language?: string
          lines?: Json
          notes?: string | null
          number?: string
          pack_id?: string | null
          paid_at?: string | null
          period_on?: string | null
          sent_at?: string | null
          status?: string
          subtotal_cents?: number
          taxes?: Json
          total_cents?: number
          written_by_claude?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "invoices_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "packs"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_ad_months: {
        Row: {
          account_id: string | null
          ad_id: string
          agency_id: string
          campaign_id: string | null
          campaign_name: string | null
          clicks: number
          currency: string | null
          impressions: number
          leads: number
          month: string
          name: string | null
          spend: number
          updated_at: string
        }
        Insert: {
          account_id?: string | null
          ad_id: string
          agency_id?: string
          campaign_id?: string | null
          campaign_name?: string | null
          clicks?: number
          currency?: string | null
          impressions?: number
          leads?: number
          month: string
          name?: string | null
          spend?: number
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          ad_id?: string
          agency_id?: string
          campaign_id?: string | null
          campaign_name?: string | null
          clicks?: number
          currency?: string | null
          impressions?: number
          leads?: number
          month?: string
          name?: string | null
          spend?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_ad_months_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_ads: {
        Row: {
          account_id: string | null
          ad_id: string
          adset_name: string | null
          agency_id: string
          campaign_id: string | null
          campaign_name: string | null
          clicks_30: number
          currency: string | null
          impressions_30: number
          leads_30: number
          leads_7: number
          name: string | null
          spend_30: number
          spend_7: number
          status: string | null
          updated_at: string
        }
        Insert: {
          account_id?: string | null
          ad_id: string
          adset_name?: string | null
          agency_id?: string
          campaign_id?: string | null
          campaign_name?: string | null
          clicks_30?: number
          currency?: string | null
          impressions_30?: number
          leads_30?: number
          leads_7?: number
          name?: string | null
          spend_30?: number
          spend_7?: number
          status?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          ad_id?: string
          adset_name?: string | null
          agency_id?: string
          campaign_id?: string | null
          campaign_name?: string | null
          clicks_30?: number
          currency?: string | null
          impressions_30?: number
          leads_30?: number
          leads_7?: number
          name?: string | null
          spend_30?: number
          spend_7?: number
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_ads_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_call_comments: {
        Row: {
          agency_id: string
          author_id: string | null
          body: string
          call_id: string
          created_at: string
          id: string
        }
        Insert: {
          agency_id?: string
          author_id?: string | null
          body: string
          call_id: string
          created_at?: string
          id?: string
        }
        Update: {
          agency_id?: string
          author_id?: string | null
          body?: string
          call_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_call_comments_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_call_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_call_comments_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "lead_calls"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_calls: {
        Row: {
          agency_id: string
          called_at: string
          id: string
          lead_id: string
          notes: string | null
          outcome: string
          phone_call_id: string | null
          seconds: number
          seller_id: string | null
        }
        Insert: {
          agency_id?: string
          called_at?: string
          id?: string
          lead_id: string
          notes?: string | null
          outcome: string
          phone_call_id?: string | null
          seconds?: number
          seller_id?: string | null
        }
        Update: {
          agency_id?: string
          called_at?: string
          id?: string
          lead_id?: string
          notes?: string | null
          outcome?: string
          phone_call_id?: string | null
          seconds?: number
          seller_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_calls_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_calls_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_calls_phone_call_id_fkey"
            columns: ["phone_call_id"]
            isOneToOne: false
            referencedRelation: "phone_calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_calls_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_emails: {
        Row: {
          agency_id: string
          attachments: number
          body: string | null
          created_at: string
          direction: string
          from_address: string | null
          id: string
          internet_id: string
          lead_id: string
          link: string | null
          message_id: string | null
          sent_at: string
          subject: string | null
          to_addresses: string[]
          user_id: string | null
        }
        Insert: {
          agency_id?: string
          attachments?: number
          body?: string | null
          created_at?: string
          direction: string
          from_address?: string | null
          id?: string
          internet_id: string
          lead_id: string
          link?: string | null
          message_id?: string | null
          sent_at: string
          subject?: string | null
          to_addresses?: string[]
          user_id?: string | null
        }
        Update: {
          agency_id?: string
          attachments?: number
          body?: string | null
          created_at?: string
          direction?: string
          from_address?: string | null
          id?: string
          internet_id?: string
          lead_id?: string
          link?: string | null
          message_id?: string | null
          sent_at?: string
          subject?: string | null
          to_addresses?: string[]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_emails_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_emails_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_emails_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_messages: {
        Row: {
          agency_id: string
          body: string
          by_agent: boolean
          created_at: string
          direction: string
          error: string | null
          from_cell: boolean
          id: string
          lead_id: string
          media: number
          number: string
          provider_sid: string | null
          read_at: string | null
          seller_id: string | null
          status: string
        }
        Insert: {
          agency_id?: string
          body: string
          by_agent?: boolean
          created_at?: string
          direction: string
          error?: string | null
          from_cell?: boolean
          id?: string
          lead_id: string
          media?: number
          number: string
          provider_sid?: string | null
          read_at?: string | null
          seller_id?: string | null
          status?: string
        }
        Update: {
          agency_id?: string
          body?: string
          by_agent?: boolean
          created_at?: string
          direction?: string
          error?: string | null
          from_cell?: boolean
          id?: string
          lead_id?: string
          media?: number
          number?: string
          provider_sid?: string | null
          read_at?: string | null
          seller_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_messages_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_messages_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_messages_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_sources: {
        Row: {
          active: boolean
          agency_id: string
          client_id: string | null
          connection_id: string
          created_at: string
          id: string
          last_lead_at: string | null
          name: string
          page_id: string
          picture_url: string | null
          sync_error: string | null
          sync_started_at: string | null
          synced_at: string | null
        }
        Insert: {
          active?: boolean
          agency_id?: string
          client_id?: string | null
          connection_id: string
          created_at?: string
          id?: string
          last_lead_at?: string | null
          name: string
          page_id: string
          picture_url?: string | null
          sync_error?: string | null
          sync_started_at?: string | null
          synced_at?: string | null
        }
        Update: {
          active?: boolean
          agency_id?: string
          client_id?: string | null
          connection_id?: string
          created_at?: string
          id?: string
          last_lead_at?: string | null
          name?: string
          page_id?: string
          picture_url?: string | null
          sync_error?: string | null
          sync_started_at?: string | null
          synced_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_sources_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_sources_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_sources_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "analytics_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          agency_id: string
          answers: Json
          business: string
          call_time: string | null
          client_id: string | null
          created_at: string
          email: string | null
          first_name: string
          follow_up_at: string | null
          id: string
          instagram: string | null
          last_contact_at: string | null
          last_name: string | null
          locale: string
          mail_read_at: string | null
          notes: string | null
          owner_id: string | null
          pack_id: string | null
          phone: string | null
          reasons: string[]
          score: number
          source: string | null
          status: string
          texts_stopped_at: string | null
          tier: string
          updated_at: string
          value_cents: number | null
          wants_call: boolean
          zoho_contact_id: string | null
          zoho_deal_id: string | null
          zoho_problem: string | null
          zoho_sent_at: string | null
        }
        Insert: {
          agency_id?: string
          answers?: Json
          business: string
          call_time?: string | null
          client_id?: string | null
          created_at?: string
          email?: string | null
          first_name: string
          follow_up_at?: string | null
          id?: string
          instagram?: string | null
          last_contact_at?: string | null
          last_name?: string | null
          locale?: string
          mail_read_at?: string | null
          notes?: string | null
          owner_id?: string | null
          pack_id?: string | null
          phone?: string | null
          reasons?: string[]
          score?: number
          source?: string | null
          status?: string
          texts_stopped_at?: string | null
          tier?: string
          updated_at?: string
          value_cents?: number | null
          wants_call?: boolean
          zoho_contact_id?: string | null
          zoho_deal_id?: string | null
          zoho_problem?: string | null
          zoho_sent_at?: string | null
        }
        Update: {
          agency_id?: string
          answers?: Json
          business?: string
          call_time?: string | null
          client_id?: string | null
          created_at?: string
          email?: string | null
          first_name?: string
          follow_up_at?: string | null
          id?: string
          instagram?: string | null
          last_contact_at?: string | null
          last_name?: string | null
          locale?: string
          mail_read_at?: string | null
          notes?: string | null
          owner_id?: string | null
          pack_id?: string | null
          phone?: string | null
          reasons?: string[]
          score?: number
          source?: string | null
          status?: string
          texts_stopped_at?: string | null
          tier?: string
          updated_at?: string
          value_cents?: number | null
          wants_call?: boolean
          zoho_contact_id?: string | null
          zoho_deal_id?: string | null
          zoho_problem?: string | null
          zoho_sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "packs"
            referencedColumns: ["id"]
          },
        ]
      }
      logo_requests: {
        Row: {
          agency_id: string
          asked_by: string | null
          client_id: string
          closed_at: string | null
          closed_by: string | null
          created_at: string
          id: string
          note: string | null
          status: string
        }
        Insert: {
          agency_id?: string
          asked_by?: string | null
          client_id: string
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          id?: string
          note?: string | null
          status?: string
        }
        Update: {
          agency_id?: string
          asked_by?: string | null
          client_id?: string
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          id?: string
          note?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "logo_requests_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logo_requests_asked_by_fkey"
            columns: ["asked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logo_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logo_requests_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mail_apps: {
        Row: {
          agency_id: string
          client_id: string
          client_secret: string
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          agency_id?: string
          client_id: string
          client_secret: string
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          agency_id?: string
          client_id?: string
          client_secret?: string
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mail_apps_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: true
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mail_apps_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mail_boxes: {
        Row: {
          access_token: string | null
          access_until: string | null
          address: string
          agency_id: string
          created_at: string
          problem: string | null
          problem_at: string | null
          read_until: string | null
          refresh_token: string
          updated_at: string
          user_id: string
        }
        Insert: {
          access_token?: string | null
          access_until?: string | null
          address: string
          agency_id?: string
          created_at?: string
          problem?: string | null
          problem_at?: string | null
          read_until?: string | null
          refresh_token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string | null
          access_until?: string | null
          address?: string
          agency_id?: string
          created_at?: string
          problem?: string | null
          problem_at?: string | null
          read_until?: string | null
          refresh_token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mail_boxes_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mail_boxes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_leads: {
        Row: {
          ad_id: string | null
          ad_name: string | null
          adset_name: string | null
          agency_id: string
          answers: Json
          campaign_id: string | null
          campaign_name: string | null
          created_at: string
          external_id: string
          form_id: string | null
          form_name: string | null
          id: string
          lead_id: string
          organic: boolean
          page_id: string
          platform: string | null
          read_at: string
        }
        Insert: {
          ad_id?: string | null
          ad_name?: string | null
          adset_name?: string | null
          agency_id?: string
          answers?: Json
          campaign_id?: string | null
          campaign_name?: string | null
          created_at: string
          external_id: string
          form_id?: string | null
          form_name?: string | null
          id?: string
          lead_id: string
          organic?: boolean
          page_id: string
          platform?: string | null
          read_at?: string
        }
        Update: {
          ad_id?: string | null
          ad_name?: string | null
          adset_name?: string | null
          agency_id?: string
          answers?: Json
          campaign_id?: string | null
          campaign_name?: string | null
          created_at?: string
          external_id?: string
          form_id?: string | null
          form_name?: string | null
          id?: string
          lead_id?: string
          organic?: boolean
          page_id?: string
          platform?: string | null
          read_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meta_leads_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_leads_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      motion_prompts: {
        Row: {
          agency_id: string | null
          created_at: string
          created_by: string | null
          creator: string | null
          id: string
          kind: string
          notes: string | null
          prompt: string
          source_url: string | null
          tags: string[]
          title: string
        }
        Insert: {
          agency_id?: string | null
          created_at?: string
          created_by?: string | null
          creator?: string | null
          id?: string
          kind?: string
          notes?: string | null
          prompt: string
          source_url?: string | null
          tags?: string[]
          title: string
        }
        Update: {
          agency_id?: string | null
          created_at?: string
          created_by?: string | null
          creator?: string | null
          id?: string
          kind?: string
          notes?: string | null
          prompt?: string
          source_url?: string | null
          tags?: string[]
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "motion_prompts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          agency_id: string
          body: string | null
          client_id: string | null
          created_at: string
          id: string
          kind: string
          read_at: string | null
          title: string
          user_id: string
          video_id: string | null
        }
        Insert: {
          agency_id?: string
          body?: string | null
          client_id?: string | null
          created_at?: string
          id?: string
          kind: string
          read_at?: string | null
          title: string
          user_id: string
          video_id?: string | null
        }
        Update: {
          agency_id?: string
          body?: string | null
          client_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          read_at?: string | null
          title?: string
          user_id?: string
          video_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      onboardings: {
        Row: {
          agency_id: string
          brand_done_at: string | null
          card_skipped_at: string | null
          client_id: string
          completed_at: string | null
          contract_skipped_at: string | null
          created_at: string
          has_brand: boolean | null
          invoice_skipped_at: string | null
          questions_done_at: string | null
          references_done_at: string | null
          updated_at: string
        }
        Insert: {
          agency_id?: string
          brand_done_at?: string | null
          card_skipped_at?: string | null
          client_id: string
          completed_at?: string | null
          contract_skipped_at?: string | null
          created_at?: string
          has_brand?: boolean | null
          invoice_skipped_at?: string | null
          questions_done_at?: string | null
          references_done_at?: string | null
          updated_at?: string
        }
        Update: {
          agency_id?: string
          brand_done_at?: string | null
          card_skipped_at?: string | null
          client_id?: string
          completed_at?: string | null
          contract_skipped_at?: string | null
          created_at?: string
          has_brand?: boolean | null
          invoice_skipped_at?: string | null
          questions_done_at?: string | null
          references_done_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboardings_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onboardings_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      packs: {
        Row: {
          active: boolean
          agency_id: string
          billing: string
          created_at: string
          description: string | null
          features: string[]
          id: string
          name: string
          price_cents: number
          revision_rounds: number
          sort: number
          updated_at: string
          videos_per_month: number | null
        }
        Insert: {
          active?: boolean
          agency_id?: string
          billing?: string
          created_at?: string
          description?: string | null
          features?: string[]
          id?: string
          name: string
          price_cents: number
          revision_rounds?: number
          sort?: number
          updated_at?: string
          videos_per_month?: number | null
        }
        Update: {
          active?: boolean
          agency_id?: string
          billing?: string
          created_at?: string
          description?: string | null
          features?: string[]
          id?: string
          name?: string
          price_cents?: number
          revision_rounds?: number
          sort?: number
          updated_at?: string
          videos_per_month?: number | null
        }
        Relationships: []
      }
      phone_calls: {
        Row: {
          agency_id: string
          client_id: string | null
          created_at: string
          direction: string
          ended_at: string | null
          id: string
          lead_id: string | null
          number: string
          provider_sid: string | null
          recording_path: string | null
          recording_seconds: number | null
          recording_sid: string | null
          recording_tries: number
          seconds: number
          seller_id: string | null
          status: string
          summary: string | null
          summary_state: string | null
        }
        Insert: {
          agency_id?: string
          client_id?: string | null
          created_at?: string
          direction?: string
          ended_at?: string | null
          id?: string
          lead_id?: string | null
          number: string
          provider_sid?: string | null
          recording_path?: string | null
          recording_seconds?: number | null
          recording_sid?: string | null
          recording_tries?: number
          seconds?: number
          seller_id?: string | null
          status?: string
          summary?: string | null
          summary_state?: string | null
        }
        Update: {
          agency_id?: string
          client_id?: string | null
          created_at?: string
          direction?: string
          ended_at?: string | null
          id?: string
          lead_id?: string | null
          number?: string
          provider_sid?: string | null
          recording_path?: string | null
          recording_seconds?: number | null
          recording_sid?: string | null
          recording_tries?: number
          seconds?: number
          seller_id?: string | null
          status?: string
          summary?: string | null
          summary_state?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "phone_calls_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "phone_calls_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "phone_calls_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "phone_calls_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_lines: {
        Row: {
          account_sid: string
          agency_id: string
          app_sid: string | null
          auth_token: string
          forward_to: string | null
          key_secret: string | null
          key_sid: string | null
          number: string | null
          number_sid: string | null
          record_calls: boolean
          texts_ready: boolean
          transcribe_calls: boolean
          trial: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          account_sid: string
          agency_id?: string
          app_sid?: string | null
          auth_token: string
          forward_to?: string | null
          key_secret?: string | null
          key_sid?: string | null
          number?: string | null
          number_sid?: string | null
          record_calls?: boolean
          texts_ready?: boolean
          transcribe_calls?: boolean
          trial?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_sid?: string
          agency_id?: string
          app_sid?: string | null
          auth_token?: string
          forward_to?: string | null
          key_secret?: string | null
          key_sid?: string | null
          number?: string | null
          number_sid?: string | null
          record_calls?: boolean
          texts_ready?: boolean
          transcribe_calls?: boolean
          trial?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "phone_lines_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: true
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "phone_lines_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          agency_id: string
          client_id: string | null
          created_at: string
          email: string
          full_name: string | null
          id: string
          paused_at: string | null
          platform_admin: boolean
          preferences: Json
          referral_code: string
          role: Database["public"]["Enums"]["user_role"]
        }
        Insert: {
          agency_id?: string
          client_id?: string | null
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          paused_at?: string | null
          platform_admin?: boolean
          preferences?: Json
          referral_code?: string
          role: Database["public"]["Enums"]["user_role"]
        }
        Update: {
          agency_id?: string
          client_id?: string | null
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          paused_at?: string | null
          platform_admin?: boolean
          preferences?: Json
          referral_code?: string
          role?: Database["public"]["Enums"]["user_role"]
        }
        Relationships: [
          {
            foreignKeyName: "profiles_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      reference_library: {
        Row: {
          active: boolean
          agency_id: string | null
          cover_path: string | null
          created_at: string
          created_by: string | null
          id: string
          note: string | null
          platform: string
          sort: number
          tags: string[]
          title: string
          url: string
        }
        Insert: {
          active?: boolean
          agency_id?: string | null
          cover_path?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          platform: string
          sort?: number
          tags?: string[]
          title: string
          url: string
        }
        Update: {
          active?: boolean
          agency_id?: string | null
          cover_path?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          platform?: string
          sort?: number
          tags?: string[]
          title?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "reference_library_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reference_videos: {
        Row: {
          agency_id: string
          analysis: Json | null
          attempts: number
          client_id: string
          created_at: string
          created_by: string | null
          duration: number | null
          error: string | null
          finished_at: string | null
          focus: string[]
          id: string
          library_id: string | null
          note: string | null
          owner: string | null
          platform: string
          progress: string | null
          sheets: string[]
          started_at: string | null
          stats: Json | null
          status: Database["public"]["Enums"]["agent_status"]
          title: string | null
          url: string
          video_id: string | null
          watched: boolean
        }
        Insert: {
          agency_id?: string
          analysis?: Json | null
          attempts?: number
          client_id: string
          created_at?: string
          created_by?: string | null
          duration?: number | null
          error?: string | null
          finished_at?: string | null
          focus?: string[]
          id?: string
          library_id?: string | null
          note?: string | null
          owner?: string | null
          platform: string
          progress?: string | null
          sheets?: string[]
          started_at?: string | null
          stats?: Json | null
          status?: Database["public"]["Enums"]["agent_status"]
          title?: string | null
          url: string
          video_id?: string | null
          watched?: boolean
        }
        Update: {
          agency_id?: string
          analysis?: Json | null
          attempts?: number
          client_id?: string
          created_at?: string
          created_by?: string | null
          duration?: number | null
          error?: string | null
          finished_at?: string | null
          focus?: string[]
          id?: string
          library_id?: string | null
          note?: string | null
          owner?: string | null
          platform?: string
          progress?: string | null
          sheets?: string[]
          started_at?: string | null
          stats?: Json | null
          status?: Database["public"]["Enums"]["agent_status"]
          title?: string | null
          url?: string
          video_id?: string | null
          watched?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "reference_videos_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reference_videos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reference_videos_library_id_fkey"
            columns: ["library_id"]
            isOneToOne: false
            referencedRelation: "reference_library"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reference_videos_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          agency_id: string
          client_id: string | null
          company: string | null
          created_at: string
          credits: number
          email: string | null
          id: string
          message: string | null
          name: string
          phone: string | null
          referrer_id: string | null
          status: string
          updated_at: string
        }
        Insert: {
          agency_id?: string
          client_id?: string | null
          company?: string | null
          created_at?: string
          credits?: number
          email?: string | null
          id?: string
          message?: string | null
          name: string
          phone?: string | null
          referrer_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          agency_id?: string
          client_id?: string | null
          company?: string | null
          created_at?: string
          credits?: number
          email?: string | null
          id?: string
          message?: string | null
          name?: string
          phone?: string | null
          referrer_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      script_revisions: {
        Row: {
          agency_id: string
          beats: Json | null
          body: string | null
          created_at: string
          created_by: string | null
          edit_prompt: string | null
          id: string
          kind: Database["public"]["Enums"]["script_revision_kind"]
          reply: string | null
          request: string | null
          restored_from: string | null
          shoot_plan: Json | null
          shot_list: Json | null
          video_id: string
        }
        Insert: {
          agency_id?: string
          beats?: Json | null
          body?: string | null
          created_at?: string
          created_by?: string | null
          edit_prompt?: string | null
          id?: string
          kind: Database["public"]["Enums"]["script_revision_kind"]
          reply?: string | null
          request?: string | null
          restored_from?: string | null
          shoot_plan?: Json | null
          shot_list?: Json | null
          video_id: string
        }
        Update: {
          agency_id?: string
          beats?: Json | null
          body?: string | null
          created_at?: string
          created_by?: string | null
          edit_prompt?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["script_revision_kind"]
          reply?: string | null
          request?: string | null
          restored_from?: string | null
          shoot_plan?: Json | null
          shot_list?: Json | null
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "script_revisions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "script_revisions_restored_from_fkey"
            columns: ["restored_from"]
            isOneToOne: false
            referencedRelation: "script_revisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "script_revisions_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      scripts: {
        Row: {
          agency_id: string
          beats: Json | null
          approved_at: string | null
          approved_by: string | null
          body: string
          client_note: string | null
          design_brief: Json | null
          design_templates: string[]
          drafted_by_claude: boolean
          edit_prompt: string | null
          shoot_plan: Json | null
          shot_list: Json
          status: Database["public"]["Enums"]["script_status"]
          trend_report_id: string | null
          updated_at: string
          video_id: string
        }
        Insert: {
          agency_id?: string
          beats?: Json | null
          approved_at?: string | null
          approved_by?: string | null
          body?: string
          client_note?: string | null
          design_brief?: Json | null
          design_templates?: string[]
          drafted_by_claude?: boolean
          edit_prompt?: string | null
          shoot_plan?: Json | null
          shot_list?: Json
          status?: Database["public"]["Enums"]["script_status"]
          trend_report_id?: string | null
          updated_at?: string
          video_id: string
        }
        Update: {
          agency_id?: string
          beats?: Json | null
          approved_at?: string | null
          approved_by?: string | null
          body?: string
          client_note?: string | null
          design_brief?: Json | null
          design_templates?: string[]
          drafted_by_claude?: boolean
          edit_prompt?: string | null
          shoot_plan?: Json | null
          shot_list?: Json
          status?: Database["public"]["Enums"]["script_status"]
          trend_report_id?: string | null
          updated_at?: string
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scripts_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scripts_trend_report_id_fkey"
            columns: ["trend_report_id"]
            isOneToOne: false
            referencedRelation: "trend_reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scripts_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: true
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_calendars: {
        Row: {
          active: boolean
          agency_id: string
          days_ahead: number
          hours: Json
          minutes: number
          notice_hours: number
          profile_id: string
          slug: string
          timezone: string
          title: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          agency_id?: string
          days_ahead?: number
          hours?: Json
          minutes?: number
          notice_hours?: number
          profile_id: string
          slug: string
          timezone?: string
          title?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          agency_id?: string
          days_ahead?: number
          hours?: Json
          minutes?: number
          notice_hours?: number
          profile_id?: string
          slug?: string
          timezone?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seller_calendars_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seller_calendars_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shoot_calendars: {
        Row: {
          active: boolean
          agency_id: string
          days_ahead: number
          hours: Json
          minutes: number
          notice_hours: number
          profile_id: string
          timezone: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          agency_id?: string
          days_ahead?: number
          hours?: Json
          minutes?: number
          notice_hours?: number
          profile_id: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          agency_id?: string
          days_ahead?: number
          hours?: Json
          minutes?: number
          notice_hours?: number
          profile_id?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shoot_calendars_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shoot_calendars_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shoot_ratings: {
        Row: {
          agency_id: string
          arrival: string | null
          attitude: number | null
          client_id: string
          comment: string | null
          created_at: string
          direction: number | null
          held: boolean
          id: string
          overall: number | null
          preparation: number | null
          rated_by: string | null
          starts_at: string
          videographer_id: string
        }
        Insert: {
          agency_id?: string
          arrival?: string | null
          attitude?: number | null
          client_id: string
          comment?: string | null
          created_at?: string
          direction?: number | null
          held?: boolean
          id?: string
          overall?: number | null
          preparation?: number | null
          rated_by?: string | null
          starts_at: string
          videographer_id: string
        }
        Update: {
          agency_id?: string
          arrival?: string | null
          attitude?: number | null
          client_id?: string
          comment?: string | null
          created_at?: string
          direction?: number | null
          held?: boolean
          id?: string
          overall?: number | null
          preparation?: number | null
          rated_by?: string | null
          starts_at?: string
          videographer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shoot_ratings_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shoot_ratings_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shoot_ratings_rated_by_fkey"
            columns: ["rated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shoot_ratings_videographer_id_fkey"
            columns: ["videographer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shoots: {
        Row: {
          agency_id: string
          booked_by: string | null
          client_note: string | null
          created_at: string
          ends_at: string | null
          id: string
          location: string | null
          needs: string | null
          starts_at: string
          video_id: string
        }
        Insert: {
          agency_id?: string
          booked_by?: string | null
          client_note?: string | null
          created_at?: string
          ends_at?: string | null
          id?: string
          location?: string | null
          needs?: string | null
          starts_at: string
          video_id: string
        }
        Update: {
          agency_id?: string
          booked_by?: string | null
          client_note?: string | null
          created_at?: string
          ends_at?: string | null
          id?: string
          location?: string | null
          needs?: string | null
          starts_at?: string
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shoots_booked_by_fkey"
            columns: ["booked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shoots_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      sound_files: {
        Row: {
          agency_id: string | null
          analysis: Json | null
          created_at: string
          drive_file_id: string
          duration: number
          folder: string
          id: string
          library_id: string
          mood: string | null
          name: string
          tags: string[]
        }
        Insert: {
          agency_id?: string | null
          analysis?: Json | null
          created_at?: string
          drive_file_id: string
          duration?: number
          folder?: string
          id?: string
          library_id: string
          mood?: string | null
          name: string
          tags?: string[]
        }
        Update: {
          agency_id?: string | null
          analysis?: Json | null
          created_at?: string
          drive_file_id?: string
          duration?: number
          folder?: string
          id?: string
          library_id?: string
          mood?: string | null
          name?: string
          tags?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "sound_files_library_id_fkey"
            columns: ["library_id"]
            isOneToOne: false
            referencedRelation: "sound_libraries"
            referencedColumns: ["id"]
          },
        ]
      }
      sound_libraries: {
        Row: {
          agency_id: string | null
          created_at: string
          created_by: string | null
          drive_folder_id: string | null
          error: string | null
          file_count: number
          id: string
          kind: Database["public"]["Enums"]["sound_library_kind"]
          license: string
          name: string
          progress: string | null
          source: string
          status: Database["public"]["Enums"]["agent_status"]
          synced_at: string | null
        }
        Insert: {
          agency_id?: string | null
          created_at?: string
          created_by?: string | null
          drive_folder_id?: string | null
          error?: string | null
          file_count?: number
          id?: string
          kind: Database["public"]["Enums"]["sound_library_kind"]
          license?: string
          name: string
          progress?: string | null
          source?: string
          status?: Database["public"]["Enums"]["agent_status"]
          synced_at?: string | null
        }
        Update: {
          agency_id?: string | null
          created_at?: string
          created_by?: string | null
          drive_folder_id?: string | null
          error?: string | null
          file_count?: number
          id?: string
          kind?: Database["public"]["Enums"]["sound_library_kind"]
          license?: string
          name?: string
          progress?: string | null
          source?: string
          status?: Database["public"]["Enums"]["agent_status"]
          synced_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sound_libraries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_links: {
        Row: {
          account_name: string | null
          agency_id: string
          card_required: boolean
          live: boolean
          secret_key: string
          updated_at: string
          updated_by: string | null
          webhook_id: string | null
          webhook_secret: string | null
        }
        Insert: {
          account_name?: string | null
          agency_id?: string
          card_required?: boolean
          live: boolean
          secret_key: string
          updated_at?: string
          updated_by?: string | null
          webhook_id?: string | null
          webhook_secret?: string | null
        }
        Update: {
          account_name?: string | null
          agency_id?: string
          card_required?: boolean
          live?: boolean
          secret_key?: string
          updated_at?: string
          updated_by?: string | null
          webhook_id?: string | null
          webhook_secret?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stripe_links_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: true
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stripe_links_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      studio_settings: {
        Row: {
          address: string | null
          agency_id: string
          business_name: string
          currency: string
          email: string | null
          invoice_prefix: string
          next_invoice_number: number
          payment_instructions: string | null
          payment_terms_days: number
          phone: string | null
          referral_reward: number
          taxes: Json
          updated_at: string
          website: string | null
        }
        Insert: {
          address?: string | null
          agency_id?: string
          business_name?: string
          currency?: string
          email?: string | null
          invoice_prefix?: string
          next_invoice_number?: number
          payment_instructions?: string | null
          payment_terms_days?: number
          phone?: string | null
          referral_reward?: number
          taxes?: Json
          updated_at?: string
          website?: string | null
        }
        Update: {
          address?: string | null
          agency_id?: string
          business_name?: string
          currency?: string
          email?: string | null
          invoice_prefix?: string
          next_invoice_number?: number
          payment_instructions?: string | null
          payment_terms_days?: number
          phone?: string | null
          referral_reward?: number
          taxes?: Json
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "studio_settings_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: true
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
        ]
      }
      support_calls: {
        Row: {
          agency_id: string
          called_at: string
          client_id: string
          id: string
          notes: string | null
          outcome: string
          phone_call_id: string | null
          request_id: string | null
          seconds: number
          staff_id: string | null
        }
        Insert: {
          agency_id?: string
          called_at?: string
          client_id: string
          id?: string
          notes?: string | null
          outcome: string
          phone_call_id?: string | null
          request_id?: string | null
          seconds?: number
          staff_id?: string | null
        }
        Update: {
          agency_id?: string
          called_at?: string
          client_id?: string
          id?: string
          notes?: string | null
          outcome?: string
          phone_call_id?: string | null
          request_id?: string | null
          seconds?: number
          staff_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_calls_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_calls_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_calls_phone_call_id_fkey"
            columns: ["phone_call_id"]
            isOneToOne: false
            referencedRelation: "phone_calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_calls_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "support_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_calls_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      support_requests: {
        Row: {
          agency_id: string
          asked_by: string | null
          call_at: string | null
          client_id: string
          closed_at: string | null
          closed_by: string | null
          created_at: string
          id: string
          note: string | null
          phone: string | null
          source: string
          status: string
          topic: string | null
        }
        Insert: {
          agency_id?: string
          asked_by?: string | null
          call_at?: string | null
          client_id: string
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          id?: string
          note?: string | null
          phone?: string | null
          source?: string
          status?: string
          topic?: string | null
        }
        Update: {
          agency_id?: string
          asked_by?: string | null
          call_at?: string | null
          client_id?: string
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          id?: string
          note?: string | null
          phone?: string | null
          source?: string
          status?: string
          topic?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_requests_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_requests_asked_by_fkey"
            columns: ["asked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_requests_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      text_agent_leads: {
        Row: {
          agency_id: string
          created_at: string
          lead_id: string
          next_at: string | null
          status: string
          step: number
          tries: number
          updated_at: string
          why: string | null
        }
        Insert: {
          agency_id?: string
          created_at?: string
          lead_id: string
          next_at?: string | null
          status?: string
          step?: number
          tries?: number
          updated_at?: string
          why?: string | null
        }
        Update: {
          agency_id?: string
          created_at?: string
          lead_id?: string
          next_at?: string | null
          status?: string
          step?: number
          tries?: number
          updated_at?: string
          why?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "text_agent_leads_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "text_agent_leads_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      text_agents: {
        Row: {
          active: boolean
          active_since: string | null
          agency_id: string
          link: boolean
          offer: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          active?: boolean
          active_since?: string | null
          agency_id?: string
          link?: boolean
          offer?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active?: boolean
          active_since?: string | null
          agency_id?: string
          link?: boolean
          offer?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "text_agents_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: true
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "text_agents_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      text_cells: {
        Row: {
          active: boolean
          agency_id: string
          created_at: string
          last_sid: string | null
          lead_id: string | null
          number: string
          problem: string | null
          problem_at: string | null
          updated_at: string
          user_id: string
          wrote_lead_id: string | null
        }
        Insert: {
          active?: boolean
          agency_id?: string
          created_at?: string
          last_sid?: string | null
          lead_id?: string | null
          number: string
          problem?: string | null
          problem_at?: string | null
          updated_at?: string
          user_id: string
          wrote_lead_id?: string | null
        }
        Update: {
          active?: boolean
          agency_id?: string
          created_at?: string
          last_sid?: string | null
          lead_id?: string | null
          number?: string
          problem?: string | null
          problem_at?: string | null
          updated_at?: string
          user_id?: string
          wrote_lead_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "text_cells_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "text_cells_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "text_cells_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "text_cells_wrote_lead_id_fkey"
            columns: ["wrote_lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      thumbnail_jobs: {
        Row: {
          agency_id: string
          at_ms: number | null
          attempts: number
          base_id: string | null
          created_at: string
          error: string | null
          finished_at: string | null
          headline: string | null
          id: string
          instructions: string | null
          progress: string | null
          requested_by: string | null
          started_at: string | null
          status: string
          version_id: string
          video_id: string
        }
        Insert: {
          agency_id?: string
          at_ms?: number | null
          attempts?: number
          base_id?: string | null
          created_at?: string
          error?: string | null
          finished_at?: string | null
          headline?: string | null
          id?: string
          instructions?: string | null
          progress?: string | null
          requested_by?: string | null
          started_at?: string | null
          status?: string
          version_id: string
          video_id: string
        }
        Update: {
          agency_id?: string
          at_ms?: number | null
          attempts?: number
          base_id?: string | null
          created_at?: string
          error?: string | null
          finished_at?: string | null
          headline?: string | null
          id?: string
          instructions?: string | null
          progress?: string | null
          requested_by?: string | null
          started_at?: string | null
          status?: string
          version_id?: string
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "thumbnail_jobs_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "thumbnail_jobs_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "thumbnail_jobs_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "thumbnail_jobs_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      thumbnails: {
        Row: {
          agency_id: string
          created_at: string
          frame_path: string | null
          headline: string
          id: string
          picked: boolean
          spec: Json
          storage_path: string
          version_id: string
          video_id: string
          why: string | null
        }
        Insert: {
          agency_id?: string
          created_at?: string
          frame_path?: string | null
          headline?: string
          id?: string
          picked?: boolean
          spec?: Json
          storage_path: string
          version_id: string
          video_id: string
          why?: string | null
        }
        Update: {
          agency_id?: string
          created_at?: string
          frame_path?: string | null
          headline?: string
          id?: string
          picked?: boolean
          spec?: Json
          storage_path?: string
          version_id?: string
          video_id?: string
          why?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "thumbnails_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "thumbnails_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "thumbnails_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      trend_reports: {
        Row: {
          accounts: string[]
          agency_id: string
          attempts: number
          audio: Json
          client_id: string
          created_at: string
          error: string | null
          findings: Json | null
          finished_at: string | null
          hashtags: string[]
          id: string
          progress: string | null
          reels: Json
          requested_by: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["agent_status"]
        }
        Insert: {
          accounts?: string[]
          agency_id?: string
          attempts?: number
          audio?: Json
          client_id: string
          created_at?: string
          error?: string | null
          findings?: Json | null
          finished_at?: string | null
          hashtags?: string[]
          id?: string
          progress?: string | null
          reels?: Json
          requested_by?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["agent_status"]
        }
        Update: {
          accounts?: string[]
          agency_id?: string
          attempts?: number
          audio?: Json
          client_id?: string
          created_at?: string
          error?: string | null
          findings?: Json | null
          finished_at?: string | null
          hashtags?: string[]
          id?: string
          progress?: string | null
          reels?: Json
          requested_by?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["agent_status"]
        }
        Relationships: [
          {
            foreignKeyName: "trend_reports_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trend_reports_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trial_openings: {
        Row: {
          agency_id: string
          attempts: number
          created_at: string
          error: string | null
          finished_at: string | null
          from_s: number
          id: string
          kind: string
          requested_by: string | null
          seconds: number | null
          started_at: string | null
          status: string
          storage_path: string | null
          to_s: number | null
          version_id: string
          video_id: string
        }
        Insert: {
          agency_id?: string
          attempts?: number
          created_at?: string
          error?: string | null
          finished_at?: string | null
          from_s: number
          id?: string
          kind: string
          requested_by?: string | null
          seconds?: number | null
          started_at?: string | null
          status?: string
          storage_path?: string | null
          to_s?: number | null
          version_id: string
          video_id: string
        }
        Update: {
          agency_id?: string
          attempts?: number
          created_at?: string
          error?: string | null
          finished_at?: string | null
          from_s?: number
          id?: string
          kind?: string
          requested_by?: string | null
          seconds?: number | null
          started_at?: string | null
          status?: string
          storage_path?: string | null
          to_s?: number | null
          version_id?: string
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trial_openings_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trial_openings_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trial_openings_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trial_openings_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      trial_plans: {
        Row: {
          account_id: string
          active: boolean
          agency_id: string
          days: number[]
          graduation: string
          post_time: string
          set_by: string | null
          updated_at: string
        }
        Insert: {
          account_id: string
          active?: boolean
          agency_id?: string
          days?: number[]
          graduation?: string
          post_time?: string
          set_by?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string
          active?: boolean
          agency_id?: string
          days?: number[]
          graduation?: string
          post_time?: string
          set_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trial_plans_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "analytics_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trial_plans_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trial_plans_set_by_fkey"
            columns: ["set_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trial_reels: {
        Row: {
          account_id: string | null
          account_name: string
          agency_id: string
          auto: boolean
          caption: string
          claimed_at: string | null
          client_id: string | null
          container_id: string | null
          cover_path: string | null
          created_at: string
          created_by: string | null
          graduation: string
          history: Json
          id: string
          media_id: string | null
          metrics: Json
          numbers_at: string | null
          numbers_problem: string | null
          opening_id: string | null
          permalink: string | null
          post_at: string
          posted_at: string | null
          problem: string | null
          problem_note: string | null
          publishing_at: string | null
          reminded_at: string | null
          shared_at: string | null
          status: string
          tries: number
          try_after: string | null
          updated_at: string
          version_id: string | null
          video_id: string
        }
        Insert: {
          account_id?: string | null
          account_name?: string
          agency_id?: string
          auto?: boolean
          caption?: string
          claimed_at?: string | null
          client_id?: string | null
          container_id?: string | null
          cover_path?: string | null
          created_at?: string
          created_by?: string | null
          graduation?: string
          history?: Json
          id?: string
          media_id?: string | null
          metrics?: Json
          numbers_at?: string | null
          numbers_problem?: string | null
          opening_id?: string | null
          permalink?: string | null
          post_at: string
          posted_at?: string | null
          problem?: string | null
          problem_note?: string | null
          publishing_at?: string | null
          reminded_at?: string | null
          shared_at?: string | null
          status?: string
          tries?: number
          try_after?: string | null
          updated_at?: string
          version_id?: string | null
          video_id: string
        }
        Update: {
          account_id?: string | null
          account_name?: string
          agency_id?: string
          auto?: boolean
          caption?: string
          claimed_at?: string | null
          client_id?: string | null
          container_id?: string | null
          cover_path?: string | null
          created_at?: string
          created_by?: string | null
          graduation?: string
          history?: Json
          id?: string
          media_id?: string | null
          metrics?: Json
          numbers_at?: string | null
          numbers_problem?: string | null
          opening_id?: string | null
          permalink?: string | null
          post_at?: string
          posted_at?: string | null
          problem?: string | null
          problem_note?: string | null
          publishing_at?: string | null
          reminded_at?: string | null
          shared_at?: string | null
          status?: string
          tries?: number
          try_after?: string | null
          updated_at?: string
          version_id?: string | null
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trial_reels_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "analytics_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trial_reels_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trial_reels_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trial_reels_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trial_reels_opening_id_fkey"
            columns: ["opening_id"]
            isOneToOne: false
            referencedRelation: "trial_openings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trial_reels_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trial_reels_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_events: {
        Row: {
          agency_id: string
          client_id: string | null
          created_at: string
          detail: Json
          id: string
          kind: string
          model: string | null
          quantity: number
          source: string
          video_id: string | null
          what: string | null
        }
        Insert: {
          agency_id?: string
          client_id?: string | null
          created_at?: string
          detail?: Json
          id?: string
          kind: string
          model?: string | null
          quantity: number
          source: string
          video_id?: string | null
          what?: string | null
        }
        Update: {
          agency_id?: string
          client_id?: string | null
          created_at?: string
          detail?: Json
          id?: string
          kind?: string
          model?: string | null
          quantity?: number
          source?: string
          video_id?: string | null
          what?: string | null
        }
        Relationships: []
      }
      versions: {
        Row: {
          agency_id: string
          created_at: string
          created_by: string | null
          decided_at: string | null
          design: Json | null
          edit_plan: Json | null
          file_name: string
          id: string
          made_by: string
          notes: string | null
          number: number
          preview: Json | null
          sent_at: string | null
          sound: Json | null
          status: Database["public"]["Enums"]["version_status"]
          storage_path: string
          video_id: string
        }
        Insert: {
          agency_id?: string
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          design?: Json | null
          edit_plan?: Json | null
          file_name: string
          id?: string
          made_by?: string
          notes?: string | null
          number: number
          preview?: Json | null
          sent_at?: string | null
          sound?: Json | null
          status?: Database["public"]["Enums"]["version_status"]
          storage_path: string
          video_id: string
        }
        Update: {
          agency_id?: string
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          design?: Json | null
          edit_plan?: Json | null
          file_name?: string
          id?: string
          made_by?: string
          notes?: string | null
          number?: number
          preview?: Json | null
          sent_at?: string | null
          sound?: Json | null
          status?: Database["public"]["Enums"]["version_status"]
          storage_path?: string
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "versions_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      videos: {
        Row: {
          agency_id: string
          aspect: string
          brief: string | null
          client_id: string | null
          created_at: string
          created_by: string | null
          due_on: string | null
          editor_id: string | null
          edit_wishes: Json | null
          footage_complete_at: string | null
          format: Database["public"]["Enums"]["video_format"]
          id: string
          internal: boolean
          post_at: string | null
          post_platforms: string[]
          status: Database["public"]["Enums"]["video_status"]
          title: string
          typography: Json | null
          updated_at: string
          videographer_id: string | null
        }
        Insert: {
          agency_id?: string
          aspect?: string
          brief?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          due_on?: string | null
          editor_id?: string | null
          edit_wishes?: Json | null
          footage_complete_at?: string | null
          format?: Database["public"]["Enums"]["video_format"]
          id?: string
          internal?: boolean
          post_at?: string | null
          post_platforms?: string[]
          status?: Database["public"]["Enums"]["video_status"]
          title: string
          typography?: Json | null
          updated_at?: string
          videographer_id?: string | null
        }
        Update: {
          agency_id?: string
          aspect?: string
          brief?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          due_on?: string | null
          editor_id?: string | null
          edit_wishes?: Json | null
          footage_complete_at?: string | null
          format?: Database["public"]["Enums"]["video_format"]
          id?: string
          internal?: boolean
          post_at?: string | null
          post_platforms?: string[]
          status?: Database["public"]["Enums"]["video_status"]
          title?: string
          typography?: Json | null
          updated_at?: string
          videographer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "videos_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "videos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "videos_editor_id_fkey"
            columns: ["editor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "videos_videographer_id_fkey"
            columns: ["videographer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      zoho_links: {
        Row: {
          access_token: string | null
          access_until: string | null
          account_name: string | null
          agency_id: string
          client_id: string
          client_secret: string
          connected_at: string | null
          org: string | null
          quote_stage: string | null
          refresh_token: string | null
          region: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          access_token?: string | null
          access_until?: string | null
          account_name?: string | null
          agency_id?: string
          client_id: string
          client_secret: string
          connected_at?: string | null
          org?: string | null
          quote_stage?: string | null
          refresh_token?: string | null
          region: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          access_token?: string | null
          access_until?: string | null
          account_name?: string | null
          agency_id?: string
          client_id?: string
          client_secret?: string
          connected_at?: string | null
          org?: string | null
          quote_stage?: string | null
          refresh_token?: string | null
          region?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "zoho_links_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: true
            referencedRelation: "agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "zoho_links_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_agent_run: {
        Args: { run?: string; agency?: string }
        Returns: Database["public"]["Tables"]["agent_runs"]["Row"][]
      }
      close_franchise_month: {
        Args: { p_agency: string; p_month: string }
        Returns: Database["public"]["Tables"]["franchise_statements"]["Row"][]
      }
      franchise_figures: {
        Args: { p_agencies: string[] }
        Returns: {
          agency_id: string
          clients: number
          given: number
          videos_open: number
          videos_out: number
          people: number
          managers: number
          packs: number
          business: boolean
          payments: boolean
          seen_at: string | null
          moved_at: string | null
        }[]
      }
      franchise_months: {
        Args: { p_agencies: string[]; p_from: string }
        Returns: { agency_id: string; month: string; currency: string; received_cents: number; payments: number }[]
      }
      franchise_owed: {
        Args: { p_agency: string; p_until: string }
        Returns: { invoice_id: string; number: string; client: string; paid_on: string; currency: string; amount_cents: number }[]
      }
      last_seen: { Args: { p_agencies: string[] }; Returns: { user_id: string; agency_id: string; seen_at: string | null }[] }
      move_client: { Args: { p_client: string; p_to: string }; Returns: undefined }
      take_invoice_number: { Args: { agency: string }; Returns: string }
    }
    Enums: {
      agent_status: "queued" | "running" | "done" | "failed"
      edit_job_source: "launch" | "editor_fix" | "client_changes"
      edit_job_status: "queued" | "running" | "done" | "failed" | "cancelled"
      footage_source: "upload" | "drive"
      script_revision_kind:
        | "written"
        | "revised"
        | "edited"
        | "pasted"
        | "restored"
        | "client"
      script_status:
        | "draft"
        | "client_review"
        | "changes_requested"
        | "approved"
      sound_library_kind: "music" | "sfx"
      user_role: "admin" | "editor" | "videographer" | "client" | "seller" | "support"
      version_status:
        | "draft"
        | "fixes_requested"
        | "client_review"
        | "changes_requested"
        | "approved"
      video_format: "social_short" | "ad" | "podcast_clip"
      video_status:
        | "script"
        | "shoot"
        | "footage_in"
        | "editing"
        | "editor_check"
        | "client_review"
        | "approved"
        | "delivered"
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
      agent_status: ["queued", "running", "done", "failed"],
      edit_job_source: ["launch", "editor_fix", "client_changes"],
      edit_job_status: ["queued", "running", "done", "failed", "cancelled"],
      footage_source: ["upload", "drive"],
      script_revision_kind: [
        "written",
        "revised",
        "edited",
        "pasted",
        "restored",
        "client",
      ],
      script_status: [
        "draft",
        "client_review",
        "changes_requested",
        "approved",
      ],
      sound_library_kind: ["music", "sfx"],
      user_role: ["admin", "editor", "videographer", "client", "seller", "support"],
      version_status: [
        "draft",
        "fixes_requested",
        "client_review",
        "changes_requested",
        "approved",
      ],
      video_format: ["social_short", "ad", "podcast_clip"],
      video_status: [
        "script",
        "shoot",
        "footage_in",
        "editing",
        "editor_check",
        "client_review",
        "approved",
        "delivered",
      ],
    },
  },
} as const
