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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      ai_usage: {
        Row: {
          cache_read_tokens: number
          cache_write_tokens: number
          calls: number
          day: string
          input_tokens: number
          label: string
          model: string
          output_tokens: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cache_read_tokens?: number
          cache_write_tokens?: number
          calls?: number
          day: string
          input_tokens?: number
          label: string
          model?: string
          output_tokens?: number
          updated_at?: string
        }
        Update: {
          cache_read_tokens?: number
          cache_write_tokens?: number
          calls?: number
          day?: string
          input_tokens?: number
          label?: string
          model?: string
          output_tokens?: number
          updated_at?: string
        }
        Relationships: []
      }
      atlas_districts: {
        Row: {
          checks: NonNullable<Json>
          district: string
          meta: NonNullable<Json>
          name_hi: string
          overview: Json | null
          published_at: string | null
          status: string
          updated_at: string
          versions: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          checks?: NonNullable<Json>
          district: string
          meta?: NonNullable<Json>
          name_hi?: string
          overview?: Json | null
          published_at?: string | null
          status?: string
          updated_at?: string
          versions?: NonNullable<Json>
        }
        Update: {
          checks?: NonNullable<Json>
          district?: string
          meta?: NonNullable<Json>
          name_hi?: string
          overview?: Json | null
          published_at?: string | null
          status?: string
          updated_at?: string
          versions?: NonNullable<Json>
        }
        Relationships: []
      }
      atlas_facts: {
        Row: {
          chapter: string
          chapter_key: string
          edited: boolean
          entities: string[]
          flags: number
          heading: string
          hi_ai: boolean
          id: string
          in_file: boolean
          key: string
          note: string
          position: number
          source: string
          status: string
          subject: string
          table_head: string
          text_en: string
          text_hi: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chapter?: string
          chapter_key?: string
          edited?: boolean
          entities?: string[]
          flags?: number
          heading?: string
          hi_ai?: boolean
          id?: string
          in_file?: boolean
          key: string
          note?: string
          position?: number
          source?: string
          status?: string
          subject?: string
          table_head?: string
          text_en?: string
          text_hi?: string
          updated_at?: string
        }
        Update: {
          chapter?: string
          chapter_key?: string
          edited?: boolean
          entities?: string[]
          flags?: number
          heading?: string
          hi_ai?: boolean
          id?: string
          in_file?: boolean
          key?: string
          note?: string
          position?: number
          source?: string
          status?: string
          subject?: string
          table_head?: string
          text_en?: string
          text_hi?: string
          updated_at?: string
        }
        Relationships: []
      }
      atlas_layers: {
        Row: {
          approx: boolean
          edited: boolean
          grp: string
          items: NonNullable<Json>
          key: string
          name_en: string
          name_hi: string
          note: string
          position: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approx?: boolean
          edited?: boolean
          grp?: string
          items?: NonNullable<Json>
          key: string
          name_en: string
          name_hi?: string
          note?: string
          position?: number
          status?: string
          updated_at?: string
        }
        Update: {
          approx?: boolean
          edited?: boolean
          grp?: string
          items?: NonNullable<Json>
          key?: string
          name_en?: string
          name_hi?: string
          note?: string
          position?: number
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      atlas_mcqs: {
        Row: {
          answer: number
          created_at: string
          edited: boolean
          explanation: NonNullable<Json>
          id: string
          key: string
          kind: string
          note: string
          options: NonNullable<Json>
          pending: boolean
          question: NonNullable<Json>
          set_name: string
          source: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer: number
          created_at?: string
          edited?: boolean
          explanation?: NonNullable<Json>
          id?: string
          key: string
          kind: string
          note?: string
          options: NonNullable<Json>
          pending?: boolean
          question: NonNullable<Json>
          set_name?: string
          source?: string
          status?: string
          updated_at?: string
        }
        Update: {
          answer?: number
          created_at?: string
          edited?: boolean
          explanation?: NonNullable<Json>
          id?: string
          key?: string
          kind?: string
          note?: string
          options?: NonNullable<Json>
          pending?: boolean
          question?: NonNullable<Json>
          set_name?: string
          source?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      atlas_news: {
        Row: {
          created_at: string
          hidden: boolean
          how: string
          id: string
          issue_date: string
          item_id: string
          place_key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hidden?: boolean
          how: string
          id?: string
          issue_date: string
          item_id: string
          place_key: string
        }
        Update: {
          created_at?: string
          hidden?: boolean
          how?: string
          id?: string
          issue_date?: string
          item_id?: string
          place_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "atlas_news_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "ca_items"
            referencedColumns: ["id"]
          },
        ]
      }
      atlas_places: {
        Row: {
          cat: string
          district: string
          edited: boolean
          era_from: number | null
          era_to: number | null
          hi_ai: boolean
          id: string
          in_file: boolean
          key: string
          label_en: string
          label_hi: string
          lat: number
          lon: number
          months: number[]
          name_en: string
          name_hi: string
          note_en: string
          note_hi: string
          refs: NonNullable<Json>
          source: string
          status: string
          tehsil: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cat: string
          district?: string
          edited?: boolean
          era_from?: number | null
          era_to?: number | null
          hi_ai?: boolean
          id?: string
          in_file?: boolean
          key: string
          label_en?: string
          label_hi?: string
          lat: number
          lon: number
          months?: number[]
          name_en: string
          name_hi?: string
          note_en?: string
          note_hi?: string
          refs?: NonNullable<Json>
          source?: string
          status?: string
          tehsil?: string
          updated_at?: string
        }
        Update: {
          cat?: string
          district?: string
          edited?: boolean
          era_from?: number | null
          era_to?: number | null
          hi_ai?: boolean
          id?: string
          in_file?: boolean
          key?: string
          label_en?: string
          label_hi?: string
          lat?: number
          lon?: number
          months?: number[]
          name_en?: string
          name_hi?: string
          note_en?: string
          note_hi?: string
          refs?: NonNullable<Json>
          source?: string
          status?: string
          tehsil?: string
          updated_at?: string
        }
        Relationships: []
      }
      atlas_reports: {
        Row: {
          correction: string
          created_at: string
          id: string
          kind: string
          label: string
          message: string
          note: string
          page: string
          ref: string
          status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          correction?: string
          created_at?: string
          id?: string
          kind: string
          label?: string
          message: string
          note?: string
          page?: string
          ref: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          correction?: string
          created_at?: string
          id?: string
          kind?: string
          label?: string
          message?: string
          note?: string
          page?: string
          ref?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      atlas_suggestions: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          facts: string[]
          id: string
          key: string
          kind: string
          place_key: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data: NonNullable<Json>
          facts?: string[]
          id?: string
          key: string
          kind: string
          place_key?: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          facts?: string[]
          id?: string
          key?: string
          kind?: string
          place_key?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      atlas_usage: {
        Row: {
          day: string
          kind: string
          n: number
          ref: string
        }
        ComputedFields: never
        Insert: {
          day: string
          kind: string
          n?: number
          ref: string
        }
        Update: {
          day?: string
          kind?: string
          n?: number
          ref?: string
        }
        Relationships: []
      }
      aw_calls: {
        Row: {
          cancel_reason: string
          created_at: string
          done_at: string | null
          id: string
          link: string
          mentor_id: string | null
          mode: string | null
          notes: string
          phone: string
          preferred: string
          scheduled_at: string | null
          status: string
          subscription_id: string | null
          topic: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancel_reason?: string
          created_at?: string
          done_at?: string | null
          id?: string
          link?: string
          mentor_id?: string | null
          mode?: string | null
          notes?: string
          phone?: string
          preferred?: string
          scheduled_at?: string | null
          status?: string
          subscription_id?: string | null
          topic: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_reason?: string
          created_at?: string
          done_at?: string | null
          id?: string
          link?: string
          mentor_id?: string | null
          mode?: string | null
          notes?: string
          phone?: string
          preferred?: string
          scheduled_at?: string | null
          status?: string
          subscription_id?: string | null
          topic?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aw_calls_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "aw_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      aw_chat_seen: {
        Row: {
          copy_id: string
          seen_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          copy_id: string
          seen_at?: string
          user_id: string
        }
        Update: {
          copy_id?: string
          seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aw_chat_seen_copy_id_fkey"
            columns: ["copy_id"]
            isOneToOne: false
            referencedRelation: "aw_copies"
            referencedColumns: ["id"]
          },
        ]
      }
      aw_copies: {
        Row: {
          ai_audit: Json | null
          ai_audit_at: string | null
          ai_precheck: Json | null
          ai_precheck_at: string | null
          answer_path: string | null
          checked_at: string | null
          checked_path: string | null
          code: string
          created_at: string
          evaluator_id: string | null
          feedback: string
          id: string
          kind: string
          locked_until: string | null
          marks: number | null
          max_marks: number | null
          pages: number
          paper: string | null
          parts: NonNullable<Json>
          question_count: number
          question_id: string | null
          review_note: string
          reviewer_id: string | null
          sent_back: number
          status: string
          subject: string | null
          submitted_at: string | null
          subscription_id: string | null
          taken_at: string | null
          test_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_audit?: Json | null
          ai_audit_at?: string | null
          ai_precheck?: Json | null
          ai_precheck_at?: string | null
          answer_path?: string | null
          checked_at?: string | null
          checked_path?: string | null
          code?: string
          created_at?: string
          evaluator_id?: string | null
          feedback?: string
          id?: string
          kind: string
          locked_until?: string | null
          marks?: number | null
          max_marks?: number | null
          pages?: number
          paper?: string | null
          parts?: NonNullable<Json>
          question_count?: number
          question_id?: string | null
          review_note?: string
          reviewer_id?: string | null
          sent_back?: number
          status?: string
          subject?: string | null
          submitted_at?: string | null
          subscription_id?: string | null
          taken_at?: string | null
          test_id?: string | null
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          ai_audit?: Json | null
          ai_audit_at?: string | null
          ai_precheck?: Json | null
          ai_precheck_at?: string | null
          answer_path?: string | null
          checked_at?: string | null
          checked_path?: string | null
          code?: string
          created_at?: string
          evaluator_id?: string | null
          feedback?: string
          id?: string
          kind?: string
          locked_until?: string | null
          marks?: number | null
          max_marks?: number | null
          pages?: number
          paper?: string | null
          parts?: NonNullable<Json>
          question_count?: number
          question_id?: string | null
          review_note?: string
          reviewer_id?: string | null
          sent_back?: number
          status?: string
          subject?: string | null
          submitted_at?: string | null
          subscription_id?: string | null
          taken_at?: string | null
          test_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aw_copies_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "aw_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aw_copies_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "aw_subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aw_copies_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "aw_tests"
            referencedColumns: ["id"]
          },
        ]
      }
      aw_copy_events: {
        Row: {
          action: string
          actor: string | null
          copy_id: string
          created_at: string
          id: string
          note: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          copy_id: string
          created_at?: string
          id?: string
          note?: string
        }
        Update: {
          action?: string
          actor?: string | null
          copy_id?: string
          created_at?: string
          id?: string
          note?: string
        }
        Relationships: [
          {
            foreignKeyName: "aw_copy_events_copy_id_fkey"
            columns: ["copy_id"]
            isOneToOne: false
            referencedRelation: "aw_copies"
            referencedColumns: ["id"]
          },
        ]
      }
      aw_coupon_claims: {
        Row: {
          coupon_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          coupon_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          coupon_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aw_coupon_claims_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "aw_coupons"
            referencedColumns: ["id"]
          },
        ]
      }
      aw_coupons: {
        Row: {
          active: boolean
          code: string
          created_at: string
          ends_at: string | null
          id: string
          kind: string
          max_uses: number | null
          note: string
          once_per_student: boolean
          plan_ids: string[]
          starts_at: string | null
          updated_at: string
          uses: number
          value: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          ends_at?: string | null
          id?: string
          kind: string
          max_uses?: number | null
          note?: string
          once_per_student?: boolean
          plan_ids?: string[]
          starts_at?: string | null
          updated_at?: string
          uses?: number
          value: number
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          ends_at?: string | null
          id?: string
          kind?: string
          max_uses?: number | null
          note?: string
          once_per_student?: boolean
          plan_ids?: string[]
          starts_at?: string | null
          updated_at?: string
          uses?: number
          value?: number
        }
        Relationships: []
      }
      aw_credits: {
        Row: {
          call_id: string | null
          copy_id: string | null
          created_at: string
          delta: number
          id: string
          kind: string
          reason: string
          subscription_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          call_id?: string | null
          copy_id?: string | null
          created_at?: string
          delta: number
          id?: string
          kind: string
          reason?: string
          subscription_id: string
          user_id: string
        }
        Update: {
          call_id?: string | null
          copy_id?: string | null
          created_at?: string
          delta?: number
          id?: string
          kind?: string
          reason?: string
          subscription_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aw_credits_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "aw_calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aw_credits_copy_id_fkey"
            columns: ["copy_id"]
            isOneToOne: false
            referencedRelation: "aw_copies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aw_credits_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "aw_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      aw_earnings: {
        Row: {
          amount_paise: number
          call_id: string | null
          copy_id: string | null
          created_at: string
          id: string
          paid_at: string | null
          payout_id: string | null
          staff_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_paise: number
          call_id?: string | null
          copy_id?: string | null
          created_at?: string
          id?: string
          paid_at?: string | null
          payout_id?: string | null
          staff_id?: string | null
        }
        Update: {
          amount_paise?: number
          call_id?: string | null
          copy_id?: string | null
          created_at?: string
          id?: string
          paid_at?: string | null
          payout_id?: string | null
          staff_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "aw_earnings_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: true
            referencedRelation: "aw_calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aw_earnings_copy_id_fkey"
            columns: ["copy_id"]
            isOneToOne: true
            referencedRelation: "aw_copies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aw_earnings_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "aw_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      aw_feedback: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          id: string
          owner_id: string | null
          paper: string | null
          position: number
          subject: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          id?: string
          owner_id?: string | null
          paper?: string | null
          position?: number
          subject?: string | null
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          owner_id?: string | null
          paper?: string | null
          position?: number
          subject?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      aw_invoice_counters: {
        Row: {
          last: number
          series: string
        }
        ComputedFields: never
        Insert: {
          last?: number
          series: string
        }
        Update: {
          last?: number
          series?: string
        }
        Relationships: []
      }
      aw_invoice_settings: {
        Row: {
          address: string
          email: string
          gst_rate: number
          gstin: string
          id: number
          legal_name: string
          phone: string
          prefix: string
          sac: string
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          email?: string
          gst_rate?: number
          gstin?: string
          id?: number
          legal_name?: string
          phone?: string
          prefix?: string
          sac?: string
          state?: string
          updated_at?: string
        }
        Update: {
          address?: string
          email?: string
          gst_rate?: number
          gstin?: string
          id?: number
          legal_name?: string
          phone?: string
          prefix?: string
          sac?: string
          state?: string
          updated_at?: string
        }
        Relationships: []
      }
      aw_late_alerts: {
        Row: {
          copy_id: string
          sent_at: string
          stage: string
        }
        ComputedFields: never
        Insert: {
          copy_id: string
          sent_at?: string
          stage: string
        }
        Update: {
          copy_id?: string
          sent_at?: string
          stage?: string
        }
        Relationships: [
          {
            foreignKeyName: "aw_late_alerts_copy_id_fkey"
            columns: ["copy_id"]
            isOneToOne: false
            referencedRelation: "aw_copies"
            referencedColumns: ["id"]
          },
        ]
      }
      aw_messages: {
        Row: {
          body: string
          copy_id: string
          created_at: string
          id: string
          sender_id: string | null
          side: string
        }
        ComputedFields: never
        Insert: {
          body: string
          copy_id: string
          created_at?: string
          id?: string
          sender_id?: string | null
          side: string
        }
        Update: {
          body?: string
          copy_id?: string
          created_at?: string
          id?: string
          sender_id?: string | null
          side?: string
        }
        Relationships: [
          {
            foreignKeyName: "aw_messages_copy_id_fkey"
            columns: ["copy_id"]
            isOneToOne: false
            referencedRelation: "aw_copies"
            referencedColumns: ["id"]
          },
        ]
      }
      aw_payouts: {
        Row: {
          amount_paise: number
          id: string
          items: number
          paid_at: string
          paid_by: string | null
          period_from: string
          period_to: string
          reference: string
          staff_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_paise: number
          id?: string
          items: number
          paid_at?: string
          paid_by?: string | null
          period_from: string
          period_to: string
          reference?: string
          staff_id?: string | null
        }
        Update: {
          amount_paise?: number
          id?: string
          items?: number
          paid_at?: string
          paid_by?: string | null
          period_from?: string
          period_to?: string
          reference?: string
          staff_id?: string | null
        }
        Relationships: []
      }
      aw_plans: {
        Row: {
          ai_audit: boolean
          ai_precheck: boolean
          call_credits: number
          created_at: string
          daily_answers: number
          description: string
          id: string
          name: string
          on_sale: boolean
          paper_credits: number
          position: number
          price_paise: number
          updated_at: string
          validity_days: number
        }
        ComputedFields: never
        Insert: {
          ai_audit?: boolean
          ai_precheck?: boolean
          call_credits?: number
          created_at?: string
          daily_answers?: number
          description?: string
          id?: string
          name: string
          on_sale?: boolean
          paper_credits?: number
          position?: number
          price_paise: number
          updated_at?: string
          validity_days: number
        }
        Update: {
          ai_audit?: boolean
          ai_precheck?: boolean
          call_credits?: number
          created_at?: string
          daily_answers?: number
          description?: string
          id?: string
          name?: string
          on_sale?: boolean
          paper_credits?: number
          position?: number
          price_paise?: number
          updated_at?: string
          validity_days?: number
        }
        Relationships: []
      }
      aw_questions: {
        Row: {
          body: string
          created_at: string
          day: string
          file_path: string | null
          file_type: string | null
          id: string
          marks: number
          model_answer: string
          model_path: string | null
          model_type: string | null
          plan_ids: string[]
          position: number
          title: string
          updated_at: string
          word_limit: number | null
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          day: string
          file_path?: string | null
          file_type?: string | null
          id?: string
          marks?: number
          model_answer?: string
          model_path?: string | null
          model_type?: string | null
          plan_ids?: string[]
          position?: number
          title?: string
          updated_at?: string
          word_limit?: number | null
        }
        Update: {
          body?: string
          created_at?: string
          day?: string
          file_path?: string | null
          file_type?: string | null
          id?: string
          marks?: number
          model_answer?: string
          model_path?: string | null
          model_type?: string | null
          plan_ids?: string[]
          position?: number
          title?: string
          updated_at?: string
          word_limit?: number | null
        }
        Relationships: []
      }
      aw_ratings: {
        Row: {
          comment: string
          copy_id: string
          created_at: string
          evaluator_id: string | null
          stars: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string
          copy_id: string
          created_at?: string
          evaluator_id?: string | null
          stars: number
          updated_at?: string
          user_id: string
        }
        Update: {
          comment?: string
          copy_id?: string
          created_at?: string
          evaluator_id?: string | null
          stars?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aw_ratings_copy_id_fkey"
            columns: ["copy_id"]
            isOneToOne: true
            referencedRelation: "aw_copies"
            referencedColumns: ["id"]
          },
        ]
      }
      aw_reevals: {
        Row: {
          copy_id: string
          created_at: string
          decided_at: string | null
          id: string
          max_marks: number | null
          mentor_id: string | null
          new_marks: number | null
          old_checked_path: string | null
          old_marks: number | null
          reason: string
          reply: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          copy_id: string
          created_at?: string
          decided_at?: string | null
          id?: string
          max_marks?: number | null
          mentor_id?: string | null
          new_marks?: number | null
          old_checked_path?: string | null
          old_marks?: number | null
          reason: string
          reply?: string
          status?: string
          user_id: string
        }
        Update: {
          copy_id?: string
          created_at?: string
          decided_at?: string | null
          id?: string
          max_marks?: number | null
          mentor_id?: string | null
          new_marks?: number | null
          old_checked_path?: string | null
          old_marks?: number | null
          reason?: string
          reply?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aw_reevals_copy_id_fkey"
            columns: ["copy_id"]
            isOneToOne: true
            referencedRelation: "aw_copies"
            referencedColumns: ["id"]
          },
        ]
      }
      aw_reminder_prefs: {
        Row: {
          enabled: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      aw_reminders: {
        Row: {
          kind: string
          ref: string
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          kind: string
          ref: string
          sent_at?: string
          user_id: string
        }
        Update: {
          kind?: string
          ref?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      aw_series: {
        Row: {
          created_at: string
          description: string
          id: string
          name: string
          plan_id: string
          position: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          name: string
          plan_id: string
          position?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          name?: string
          plan_id?: string
          position?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "aw_series_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: true
            referencedRelation: "aw_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      aw_staff: {
        Row: {
          active: boolean
          created_at: string
          name: string
          phone: string
          rate_call_paise: number
          rate_daily_paise: number
          rate_paper_paise: number
          role: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          name?: string
          phone?: string
          rate_call_paise?: number
          rate_daily_paise?: number
          rate_paper_paise?: number
          role: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          name?: string
          phone?: string
          rate_call_paise?: number
          rate_daily_paise?: number
          rate_paper_paise?: number
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      aw_subjects: {
        Row: {
          active: boolean
          created_at: string
          id: string
          paper: string
          position: number
          subject: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          paper: string
          position?: number
          subject: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          paper?: string
          position?: number
          subject?: string
        }
        Relationships: []
      }
      aw_subscriptions: {
        Row: {
          amount_paise: number
          billing: NonNullable<Json>
          coupon_code: string | null
          coupon_id: string | null
          created_at: string
          discount_paise: number
          ends_at: string | null
          id: string
          invoice_no: string | null
          list_price_paise: number | null
          note: string
          paid_at: string | null
          plan: NonNullable<Json>
          plan_id: string
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
          source: string
          starts_at: string | null
          status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_paise: number
          billing?: NonNullable<Json>
          coupon_code?: string | null
          coupon_id?: string | null
          created_at?: string
          discount_paise?: number
          ends_at?: string | null
          id?: string
          invoice_no?: string | null
          list_price_paise?: number | null
          note?: string
          paid_at?: string | null
          plan: NonNullable<Json>
          plan_id: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          source?: string
          starts_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          amount_paise?: number
          billing?: NonNullable<Json>
          coupon_code?: string | null
          coupon_id?: string | null
          created_at?: string
          discount_paise?: number
          ends_at?: string | null
          id?: string
          invoice_no?: string | null
          list_price_paise?: number | null
          note?: string
          paid_at?: string | null
          plan?: NonNullable<Json>
          plan_id?: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          source?: string
          starts_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "aw_subscriptions_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "aw_coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aw_subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "aw_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      aw_tests: {
        Row: {
          created_at: string
          discussion_url: string | null
          due_at: string
          id: string
          instructions: string
          max_marks: number
          model_answer_path: string | null
          opens_at: string
          paper_path: string | null
          position: number
          series_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discussion_url?: string | null
          due_at: string
          id?: string
          instructions?: string
          max_marks?: number
          model_answer_path?: string | null
          opens_at: string
          paper_path?: string | null
          position?: number
          series_id: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          discussion_url?: string | null
          due_at?: string
          id?: string
          instructions?: string
          max_marks?: number
          model_answer_path?: string | null
          opens_at?: string
          paper_path?: string | null
          position?: number
          series_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "aw_tests_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "aw_series"
            referencedColumns: ["id"]
          },
        ]
      }
      bot_auto_replies: {
        Row: {
          buttons: NonNullable<Json>
          created_at: string
          enabled: boolean
          hits: number
          id: string
          keywords: string[]
          match_type: string
          media_type: string | null
          media_url: string | null
          priority: number
          response_text: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buttons?: NonNullable<Json>
          created_at?: string
          enabled?: boolean
          hits?: number
          id?: string
          keywords?: string[]
          match_type?: string
          media_type?: string | null
          media_url?: string | null
          priority?: number
          response_text?: string
          updated_at?: string
        }
        Update: {
          buttons?: NonNullable<Json>
          created_at?: string
          enabled?: boolean
          hits?: number
          id?: string
          keywords?: string[]
          match_type?: string
          media_type?: string | null
          media_url?: string | null
          priority?: number
          response_text?: string
          updated_at?: string
        }
        Relationships: []
      }
      bot_broadcasts: {
        Row: {
          blocked: number
          buttons: NonNullable<Json>
          created_at: string
          cursor: number | null
          failed: number
          finished_at: string | null
          id: string
          locked_until: string | null
          media_type: string | null
          media_url: string | null
          scheduled_at: string
          segment: NonNullable<Json>
          sent: number
          started_at: string | null
          status: string
          text: string
          total: number
        }
        ComputedFields: never
        Insert: {
          blocked?: number
          buttons?: NonNullable<Json>
          created_at?: string
          cursor?: number | null
          failed?: number
          finished_at?: string | null
          id?: string
          locked_until?: string | null
          media_type?: string | null
          media_url?: string | null
          scheduled_at?: string
          segment?: NonNullable<Json>
          sent?: number
          started_at?: string | null
          status?: string
          text?: string
          total?: number
        }
        Update: {
          blocked?: number
          buttons?: NonNullable<Json>
          created_at?: string
          cursor?: number | null
          failed?: number
          finished_at?: string | null
          id?: string
          locked_until?: string | null
          media_type?: string | null
          media_url?: string | null
          scheduled_at?: string
          segment?: NonNullable<Json>
          sent?: number
          started_at?: string | null
          status?: string
          text?: string
          total?: number
        }
        Relationships: []
      }
      bot_check_sessions: {
        Row: {
          chat_id: number
          marks: number | null
          photos: NonNullable<Json>
          question: string | null
          step: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chat_id: number
          marks?: number | null
          photos?: NonNullable<Json>
          question?: string | null
          step: string
          updated_at?: string
        }
        Update: {
          chat_id?: number
          marks?: number | null
          photos?: NonNullable<Json>
          question?: string | null
          step?: string
          updated_at?: string
        }
        Relationships: []
      }
      bot_commands: {
        Row: {
          action: string
          builtin: string | null
          buttons: NonNullable<Json>
          command: string
          created_at: string
          description_en: string
          description_hi: string
          enabled: boolean
          id: string
          media_type: string | null
          media_url: string | null
          response_text: string
          scope: string
          show_in_menu: boolean
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action?: string
          builtin?: string | null
          buttons?: NonNullable<Json>
          command: string
          created_at?: string
          description_en?: string
          description_hi?: string
          enabled?: boolean
          id?: string
          media_type?: string | null
          media_url?: string | null
          response_text?: string
          scope?: string
          show_in_menu?: boolean
          sort_order?: number
          updated_at?: string
        }
        Update: {
          action?: string
          builtin?: string | null
          buttons?: NonNullable<Json>
          command?: string
          created_at?: string
          description_en?: string
          description_hi?: string
          enabled?: boolean
          id?: string
          media_type?: string | null
          media_url?: string | null
          response_text?: string
          scope?: string
          show_in_menu?: boolean
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      bot_copy_sessions: {
        Row: {
          chat_id: number
          files: NonNullable<Json>
          label: string
          step: string
          target: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chat_id: number
          files?: NonNullable<Json>
          label?: string
          step?: string
          target: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          chat_id?: number
          files?: NonNullable<Json>
          label?: string
          step?: string
          target?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      bot_daily_quiz: {
        Row: {
          best_streak: number
          chat_id: number
          created_at: string
          enabled: boolean
          lang: string | null
          last_done_date: string | null
          last_sent_date: string | null
          quiz: Json | null
          revision: Json | null
          send_hour: number
          streak: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          best_streak?: number
          chat_id: number
          created_at?: string
          enabled?: boolean
          lang?: string | null
          last_done_date?: string | null
          last_sent_date?: string | null
          quiz?: Json | null
          revision?: Json | null
          send_hour?: number
          streak?: number
          updated_at?: string
        }
        Update: {
          best_streak?: number
          chat_id?: number
          created_at?: string
          enabled?: boolean
          lang?: string | null
          last_done_date?: string | null
          last_sent_date?: string | null
          quiz?: Json | null
          revision?: Json | null
          send_hour?: number
          streak?: number
          updated_at?: string
        }
        Relationships: []
      }
      bot_events: {
        Row: {
          chat_id: number
          created_at: string
          id: number
          kind: string
          name: string | null
        }
        ComputedFields: never
        Insert: {
          chat_id: number
          created_at?: string
          id?: number
          kind: string
          name?: string | null
        }
        Update: {
          chat_id?: number
          created_at?: string
          id?: number
          kind?: string
          name?: string | null
        }
        Relationships: []
      }
      bot_flashcards: {
        Row: {
          answer: string
          created_at: string
          id: string
          image_url: string | null
          order_index: number
          prompt: string
          question: string
          sections: NonNullable<Json>
          subject: string
          topic: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          created_at?: string
          id?: string
          image_url?: string | null
          order_index?: number
          prompt: string
          question: string
          sections?: NonNullable<Json>
          subject: string
          topic: string
          updated_at?: string
        }
        Update: {
          answer?: string
          created_at?: string
          id?: string
          image_url?: string | null
          order_index?: number
          prompt?: string
          question?: string
          sections?: NonNullable<Json>
          subject?: string
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      bot_mcq_questions: {
        Row: {
          answer: number
          created_at: string
          explanation_sections: NonNullable<Json>
          id: string
          image_url: string | null
          option_1: string
          option_2: string
          option_3: string
          option_4: string
          order_index: number
          question: string
          question_ext: string
          test_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer: number
          created_at?: string
          explanation_sections?: NonNullable<Json>
          id?: string
          image_url?: string | null
          option_1: string
          option_2: string
          option_3: string
          option_4: string
          order_index?: number
          question: string
          question_ext?: string
          test_id: string
          updated_at?: string
        }
        Update: {
          answer?: number
          created_at?: string
          explanation_sections?: NonNullable<Json>
          id?: string
          image_url?: string | null
          option_1?: string
          option_2?: string
          option_3?: string
          option_4?: string
          order_index?: number
          question?: string
          question_ext?: string
          test_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bot_mcq_questions_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "bot_mcq_tests"
            referencedColumns: ["id"]
          },
        ]
      }
      bot_mcq_tests: {
        Row: {
          created_at: string
          description: string
          id: string
          name: string
          order_index: number
          subject: string
          topic: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          name: string
          order_index?: number
          subject?: string
          topic?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          name?: string
          order_index?: number
          subject?: string
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      bot_revision: {
        Row: {
          box: number
          chat_id: number
          created_at: string
          due: string
          key: string
          mcq: NonNullable<Json>
          misses: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          box?: number
          chat_id: number
          created_at?: string
          due: string
          key: string
          mcq: NonNullable<Json>
          misses?: number
          updated_at?: string
        }
        Update: {
          box?: number
          chat_id?: number
          created_at?: string
          due?: string
          key?: string
          mcq?: NonNullable<Json>
          misses?: number
          updated_at?: string
        }
        Relationships: []
      }
      bot_sessions: {
        Row: {
          active_poll_id: string | null
          chat_id: number
          correct_count: number
          correct_option_id: number | null
          current_count: number
          incorrect_count: number
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_poll_id?: string | null
          chat_id: number
          correct_count?: number
          correct_option_id?: number | null
          current_count?: number
          incorrect_count?: number
          subject: string
          updated_at?: string
        }
        Update: {
          active_poll_id?: string | null
          chat_id?: number
          correct_count?: number
          correct_option_id?: number | null
          current_count?: number
          incorrect_count?: number
          subject?: string
          updated_at?: string
        }
        Relationships: []
      }
      bot_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      bot_users: {
        Row: {
          blocked: boolean
          chat_id: number
          created_at: string
          first_name: string | null
          language_code: string | null
          last_active: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          blocked?: boolean
          chat_id: number
          created_at?: string
          first_name?: string | null
          language_code?: string | null
          last_active?: string
          username?: string | null
        }
        Update: {
          blocked?: boolean
          chat_id?: number
          created_at?: string
          first_name?: string | null
          language_code?: string | null
          last_active?: string
          username?: string | null
        }
        Relationships: []
      }
      ca_articles: {
        Row: {
          created_at: string
          id: string
          issue_date: string
          parse_job: string | null
          published_at: string | null
          reason: string | null
          run_id: string | null
          site_id: string | null
          source_id: string | null
          status: string
          title: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          issue_date: string
          parse_job?: string | null
          published_at?: string | null
          reason?: string | null
          run_id?: string | null
          site_id?: string | null
          source_id?: string | null
          status?: string
          title: string
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          id?: string
          issue_date?: string
          parse_job?: string | null
          published_at?: string | null
          reason?: string | null
          run_id?: string | null
          site_id?: string | null
          source_id?: string | null
          status?: string
          title?: string
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "ca_articles_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "ca_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ca_articles_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "ca_watch_sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ca_articles_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "ca_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      ca_backfills: {
        Row: {
          created_at: string
          date_from: string
          date_to: string
          error: string | null
          finished_at: string | null
          id: string
          next_date: string
          sites: string[]
          started_by: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_from: string
          date_to: string
          error?: string | null
          finished_at?: string | null
          id?: string
          next_date: string
          sites?: string[]
          started_by?: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          date_from?: string
          date_to?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          next_date?: string
          sites?: string[]
          started_by?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      ca_clips: {
        Row: {
          created_at: string
          error: string | null
          headline: string
          id: string
          newspaper_id: string
          parts: NonNullable<Json>
          source_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          headline?: string
          id?: string
          newspaper_id: string
          parts?: NonNullable<Json>
          source_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          error?: string | null
          headline?: string
          id?: string
          newspaper_id?: string
          parts?: NonNullable<Json>
          source_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ca_clips_newspaper_id_fkey"
            columns: ["newspaper_id"]
            isOneToOne: false
            referencedRelation: "ca_newspapers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ca_clips_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "ca_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      ca_corrections: {
        Row: {
          changes: NonNullable<Json>
          created_at: string
          decided_at: string | null
          from_item_id: string | null
          id: string
          item_id: string
          status: string
          summary_en: string
          summary_hi: string
        }
        ComputedFields: never
        Insert: {
          changes?: NonNullable<Json>
          created_at?: string
          decided_at?: string | null
          from_item_id?: string | null
          id?: string
          item_id: string
          status?: string
          summary_en?: string
          summary_hi?: string
        }
        Update: {
          changes?: NonNullable<Json>
          created_at?: string
          decided_at?: string | null
          from_item_id?: string | null
          id?: string
          item_id?: string
          status?: string
          summary_en?: string
          summary_hi?: string
        }
        Relationships: [
          {
            foreignKeyName: "ca_corrections_from_item_id_fkey"
            columns: ["from_item_id"]
            isOneToOne: false
            referencedRelation: "ca_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ca_corrections_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "ca_items"
            referencedColumns: ["id"]
          },
        ]
      }
      ca_doc_additions: {
        Row: {
          also_daily: boolean
          changes: NonNullable<Json>
          created_at: string
          decided_at: string | null
          error: string | null
          facts: NonNullable<Json>
          id: string
          item_id: string
          kind: string
          magazine_id: string | null
          month: string | null
          source_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          also_daily?: boolean
          changes?: NonNullable<Json>
          created_at?: string
          decided_at?: string | null
          error?: string | null
          facts?: NonNullable<Json>
          id?: string
          item_id: string
          kind?: string
          magazine_id?: string | null
          month?: string | null
          source_id: string
          status?: string
        }
        Update: {
          also_daily?: boolean
          changes?: NonNullable<Json>
          created_at?: string
          decided_at?: string | null
          error?: string | null
          facts?: NonNullable<Json>
          id?: string
          item_id?: string
          kind?: string
          magazine_id?: string | null
          month?: string | null
          source_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ca_doc_additions_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "ca_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ca_doc_additions_magazine_id_fkey"
            columns: ["magazine_id"]
            isOneToOne: false
            referencedRelation: "ca_mags"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ca_doc_additions_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "ca_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      ca_events: {
        Row: {
          created_at: string
          embedding: string | null
          ends_on: string | null
          id: string
          kind: string
          name: string
          name_hi: string
          place: string
          starts_on: string | null
          status: string
          summary: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          embedding?: string | null
          ends_on?: string | null
          id?: string
          kind?: string
          name: string
          name_hi?: string
          place?: string
          starts_on?: string | null
          status?: string
          summary?: Json | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          embedding?: string | null
          ends_on?: string | null
          id?: string
          kind?: string
          name?: string
          name_hi?: string
          place?: string
          starts_on?: string | null
          status?: string
          summary?: Json | null
          updated_at?: string
        }
        Relationships: []
      }
      ca_issues: {
        Row: {
          approved_at: string | null
          caption: string | null
          caption_hi: string | null
          created_at: string
          design: Json | null
          error: string | null
          id: string
          item_count: number
          kind: string
          pdf_path: string | null
          pdf_path_hi: string | null
          pdf_url: string | null
          pdf_url_hi: string | null
          period: string
          posted_at: string | null
          scheduled_for: string | null
          status: string
          telegram_message_id: number | null
          telegram_message_id_hi: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          caption?: string | null
          caption_hi?: string | null
          created_at?: string
          design?: Json | null
          error?: string | null
          id?: string
          item_count?: number
          kind: string
          pdf_path?: string | null
          pdf_path_hi?: string | null
          pdf_url?: string | null
          pdf_url_hi?: string | null
          period: string
          posted_at?: string | null
          scheduled_for?: string | null
          status?: string
          telegram_message_id?: number | null
          telegram_message_id_hi?: number | null
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          caption?: string | null
          caption_hi?: string | null
          created_at?: string
          design?: Json | null
          error?: string | null
          id?: string
          item_count?: number
          kind?: string
          pdf_path?: string | null
          pdf_path_hi?: string | null
          pdf_url?: string | null
          pdf_url_hi?: string | null
          period?: string
          posted_at?: string | null
          scheduled_for?: string | null
          status?: string
          telegram_message_id?: number | null
          telegram_message_id_hi?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      ca_item_versions: {
        Row: {
          created_at: string
          headline: string
          id: string
          item_id: string
          reason: string
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          headline?: string
          id?: string
          item_id: string
          reason?: string
          snapshot: NonNullable<Json>
        }
        Update: {
          created_at?: string
          headline?: string
          id?: string
          item_id?: string
          reason?: string
          snapshot?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "ca_item_versions_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "ca_items"
            referencedColumns: ["id"]
          },
        ]
      }
      ca_items: {
        Row: {
          ai_pick: Json | null
          asked: Json | null
          asked_checked: boolean
          asked_hidden: string[]
          category: string
          collected_later: boolean
          concept: string | null
          content: Json | null
          context_sources: NonNullable<Json>
          created_at: string
          embedding: string | null
          enrich_error: string | null
          event_id: string | null
          facts: NonNullable<Json>
          format: string
          from_document: boolean
          geo: Json | null
          headline: string
          history: Json | null
          id: string
          importance: number
          issue_date: string | null
          key_embedding: string | null
          mag_combined: boolean
          mag_date: string | null
          mag_grouped: boolean
          mag_origin_sig: string | null
          mag_parent: string | null
          mag_pending: number
          mag_pinned: boolean
          mag_section: string | null
          mag_sub: string | null
          magazine_id: string | null
          needs_enrich: boolean
          origin_id: string | null
          position: number
          rajasthan: boolean
          related_item_id: string | null
          scheme_checked: boolean
          scheme_id: string | null
          source_ids: string[]
          status: string
          story_key: string | null
          story_type: string | null
          syllabus_topic_id: string | null
          unit: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_pick?: Json | null
          asked?: Json | null
          asked_checked?: boolean
          asked_hidden?: string[]
          category?: string
          collected_later?: boolean
          concept?: string | null
          content?: Json | null
          context_sources?: NonNullable<Json>
          created_at?: string
          embedding?: string | null
          enrich_error?: string | null
          event_id?: string | null
          facts?: NonNullable<Json>
          format?: string
          from_document?: boolean
          geo?: Json | null
          headline: string
          history?: Json | null
          id?: string
          importance?: number
          issue_date?: string | null
          key_embedding?: string | null
          mag_combined?: boolean
          mag_date?: string | null
          mag_grouped?: boolean
          mag_origin_sig?: string | null
          mag_parent?: string | null
          mag_pending?: number
          mag_pinned?: boolean
          mag_section?: string | null
          mag_sub?: string | null
          magazine_id?: string | null
          needs_enrich?: boolean
          origin_id?: string | null
          position?: number
          rajasthan?: boolean
          related_item_id?: string | null
          scheme_checked?: boolean
          scheme_id?: string | null
          source_ids?: string[]
          status?: string
          story_key?: string | null
          story_type?: string | null
          syllabus_topic_id?: string | null
          unit?: string | null
          updated_at?: string
        }
        Update: {
          ai_pick?: Json | null
          asked?: Json | null
          asked_checked?: boolean
          asked_hidden?: string[]
          category?: string
          collected_later?: boolean
          concept?: string | null
          content?: Json | null
          context_sources?: NonNullable<Json>
          created_at?: string
          embedding?: string | null
          enrich_error?: string | null
          event_id?: string | null
          facts?: NonNullable<Json>
          format?: string
          from_document?: boolean
          geo?: Json | null
          headline?: string
          history?: Json | null
          id?: string
          importance?: number
          issue_date?: string | null
          key_embedding?: string | null
          mag_combined?: boolean
          mag_date?: string | null
          mag_grouped?: boolean
          mag_origin_sig?: string | null
          mag_parent?: string | null
          mag_pending?: number
          mag_pinned?: boolean
          mag_section?: string | null
          mag_sub?: string | null
          magazine_id?: string | null
          needs_enrich?: boolean
          origin_id?: string | null
          position?: number
          rajasthan?: boolean
          related_item_id?: string | null
          scheme_checked?: boolean
          scheme_id?: string | null
          source_ids?: string[]
          status?: string
          story_key?: string | null
          story_type?: string | null
          syllabus_topic_id?: string | null
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ca_items_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "ca_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ca_items_mag_parent_fkey"
            columns: ["mag_parent"]
            isOneToOne: false
            referencedRelation: "ca_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ca_items_magazine_id_fkey"
            columns: ["magazine_id"]
            isOneToOne: false
            referencedRelation: "ca_mags"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ca_items_origin_id_fkey"
            columns: ["origin_id"]
            isOneToOne: false
            referencedRelation: "ca_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ca_items_related_item_id_fkey"
            columns: ["related_item_id"]
            isOneToOne: false
            referencedRelation: "ca_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ca_items_scheme_id_fkey"
            columns: ["scheme_id"]
            isOneToOne: false
            referencedRelation: "ca_schemes"
            referencedColumns: ["id"]
          },
        ]
      }
      ca_mag_seen: {
        Row: {
          fits: boolean
          item_id: string
          mag_id: string
        }
        ComputedFields: never
        Insert: {
          fits?: boolean
          item_id: string
          mag_id: string
        }
        Update: {
          fits?: boolean
          item_id?: string
          mag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ca_mag_seen_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "ca_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ca_mag_seen_mag_id_fkey"
            columns: ["mag_id"]
            isOneToOne: false
            referencedRelation: "ca_mags"
            referencedColumns: ["id"]
          },
        ]
      }
      ca_mags: {
        Row: {
          created_at: string
          date_from: string
          date_to: string
          design: Json | null
          error: string | null
          features: NonNullable<Json>
          finalized_at: string | null
          id: string
          pdf_at: string | null
          pdf_url_en: string | null
          pdf_url_hi: string | null
          post_error: string | null
          posted_at: string | null
          reorg_at: string | null
          reorg_queue: string[]
          sections: NonNullable<Json>
          site_ids: string[]
          status: string
          theme: string
          title_en: string
          title_hi: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_from: string
          date_to: string
          design?: Json | null
          error?: string | null
          features?: NonNullable<Json>
          finalized_at?: string | null
          id?: string
          pdf_at?: string | null
          pdf_url_en?: string | null
          pdf_url_hi?: string | null
          post_error?: string | null
          posted_at?: string | null
          reorg_at?: string | null
          reorg_queue?: string[]
          sections?: NonNullable<Json>
          site_ids?: string[]
          status?: string
          theme: string
          title_en: string
          title_hi?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          date_from?: string
          date_to?: string
          design?: Json | null
          error?: string | null
          features?: NonNullable<Json>
          finalized_at?: string | null
          id?: string
          pdf_at?: string | null
          pdf_url_en?: string | null
          pdf_url_hi?: string | null
          post_error?: string | null
          posted_at?: string | null
          reorg_at?: string | null
          reorg_queue?: string[]
          sections?: NonNullable<Json>
          site_ids?: string[]
          status?: string
          theme?: string
          title_en?: string
          title_hi?: string
          updated_at?: string
        }
        Relationships: []
      }
      ca_newspapers: {
        Row: {
          created_at: string
          file_deleted_at: string | null
          file_path: string
          file_size: number
          id: string
          issue_date: string
          locked_until: string | null
          official: boolean
          pages: number
          source_name: string
          work: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_deleted_at?: string | null
          file_path: string
          file_size?: number
          id?: string
          issue_date: string
          locked_until?: string | null
          official?: boolean
          pages?: number
          source_name: string
          work?: Json | null
        }
        Update: {
          created_at?: string
          file_deleted_at?: string | null
          file_path?: string
          file_size?: number
          id?: string
          issue_date?: string
          locked_until?: string | null
          official?: boolean
          pages?: number
          source_name?: string
          work?: Json | null
        }
        Relationships: []
      }
      ca_runs: {
        Row: {
          backfill_id: string | null
          discovered: string[]
          error: string | null
          finished_at: string | null
          id: string
          issue_date: string
          locked_until: string | null
          mode: string
          notified: boolean
          sites: string[] | null
          started_at: string
          started_by: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          backfill_id?: string | null
          discovered?: string[]
          error?: string | null
          finished_at?: string | null
          id?: string
          issue_date: string
          locked_until?: string | null
          mode?: string
          notified?: boolean
          sites?: string[] | null
          started_at?: string
          started_by?: string
          status?: string
          updated_at?: string
        }
        Update: {
          backfill_id?: string | null
          discovered?: string[]
          error?: string | null
          finished_at?: string | null
          id?: string
          issue_date?: string
          locked_until?: string | null
          mode?: string
          notified?: boolean
          sites?: string[] | null
          started_at?: string
          started_by?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ca_runs_backfill_id_fkey"
            columns: ["backfill_id"]
            isOneToOne: false
            referencedRelation: "ca_backfills"
            referencedColumns: ["id"]
          },
        ]
      }
      ca_schemes: {
        Row: {
          aliases: string[]
          created_at: string
          embedding: string | null
          id: string
          level: string
          name: string
          name_hi: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aliases?: string[]
          created_at?: string
          embedding?: string | null
          id?: string
          level?: string
          name: string
          name_hi?: string
          updated_at?: string
        }
        Update: {
          aliases?: string[]
          created_at?: string
          embedding?: string | null
          id?: string
          level?: string
          name?: string
          name_hi?: string
          updated_at?: string
        }
        Relationships: []
      }
      ca_sources: {
        Row: {
          chunks: number
          chunks_done: number
          content: string
          created_at: string
          doc_date: string | null
          doc_focus: string | null
          doc_lock: string | null
          doc_month: string | null
          doc_notes: NonNullable<Json>
          error: string | null
          id: string
          issue_date: string | null
          mag_date: string | null
          magazine_id: string | null
          official: boolean
          section: string
          source_name: string
          status: string
          title: string
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          chunks?: number
          chunks_done?: number
          content: string
          created_at?: string
          doc_date?: string | null
          doc_focus?: string | null
          doc_lock?: string | null
          doc_month?: string | null
          doc_notes?: NonNullable<Json>
          error?: string | null
          id?: string
          issue_date?: string | null
          mag_date?: string | null
          magazine_id?: string | null
          official?: boolean
          section: string
          source_name?: string
          status?: string
          title: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          chunks?: number
          chunks_done?: number
          content?: string
          created_at?: string
          doc_date?: string | null
          doc_focus?: string | null
          doc_lock?: string | null
          doc_month?: string | null
          doc_notes?: NonNullable<Json>
          error?: string | null
          id?: string
          issue_date?: string | null
          mag_date?: string | null
          magazine_id?: string | null
          official?: boolean
          section?: string
          source_name?: string
          status?: string
          title?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ca_sources_magazine_id_fkey"
            columns: ["magazine_id"]
            isOneToOne: false
            referencedRelation: "ca_mags"
            referencedColumns: ["id"]
          },
        ]
      }
      ca_watch_sites: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          language: string
          last_error: string | null
          last_found: number | null
          last_method: string | null
          last_run_at: string | null
          max_articles: number
          name: string
          official: boolean
          section: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          language?: string
          last_error?: string | null
          last_found?: number | null
          last_method?: string | null
          last_run_at?: string | null
          max_articles?: number
          name: string
          official?: boolean
          section?: string
          url: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          language?: string
          last_error?: string | null
          last_found?: number | null
          last_method?: string | null
          last_run_at?: string | null
          max_articles?: number
          name?: string
          official?: boolean
          section?: string
          url?: string
        }
        Relationships: []
      }
      exam_export_items: {
        Row: {
          app_id: string
          gone_at: string | null
          label: string
          lang: string
          position: number
          question_id: string
          set_id: string
          sig: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          app_id?: string
          gone_at?: string | null
          label?: string
          lang: string
          position: number
          question_id: string
          set_id: string
          sig?: string
          updated_at?: string
        }
        Update: {
          app_id?: string
          gone_at?: string | null
          label?: string
          lang?: string
          position?: number
          question_id?: string
          set_id?: string
          sig?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_export_items_set_id_fkey"
            columns: ["set_id"]
            isOneToOne: false
            referencedRelation: "exam_export_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_export_sets: {
        Row: {
          created_at: string
          downloaded: NonNullable<Json>
          filter: NonNullable<Json>
          id: string
          name: string
          titles: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          downloaded?: NonNullable<Json>
          filter?: NonNullable<Json>
          id?: string
          name: string
          titles?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          created_at?: string
          downloaded?: NonNullable<Json>
          filter?: NonNullable<Json>
          id?: string
          name?: string
          titles?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      exam_paper_queue: {
        Row: {
          attempts: number
          created_at: string
          error: string | null
          file_name: string
          file_path: string
          id: string
          locked_until: string | null
          pages: number
          pages_done: number
          paper_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          error?: string | null
          file_name?: string
          file_path: string
          id?: string
          locked_until?: string | null
          pages?: number
          pages_done?: number
          paper_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          error?: string | null
          file_name?: string
          file_path?: string
          id?: string
          locked_until?: string | null
          pages?: number
          pages_done?: number
          paper_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_paper_queue_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "exam_papers"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_papers: {
        Row: {
          checked_at: string | null
          conducted_by: string
          created_at: string
          error: string | null
          exam: string
          exam_date: string | null
          exam_syllabus_id: string | null
          id: string
          key_added: boolean
          kind: string
          lessons: NonNullable<Json>
          mcq_test_id: string | null
          pages: number
          pages_done: number
          paper_code: string
          paper_type: string
          published_at: string | null
          questions_total: number | null
          sections: NonNullable<Json>
          series: string
          source: string
          status: string
          subject: string
          syllabus_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string | null
          conducted_by?: string
          created_at?: string
          error?: string | null
          exam: string
          exam_date?: string | null
          exam_syllabus_id?: string | null
          id?: string
          key_added?: boolean
          kind?: string
          lessons?: NonNullable<Json>
          mcq_test_id?: string | null
          pages?: number
          pages_done?: number
          paper_code?: string
          paper_type?: string
          published_at?: string | null
          questions_total?: number | null
          sections?: NonNullable<Json>
          series?: string
          source?: string
          status?: string
          subject?: string
          syllabus_id?: string | null
          updated_at?: string
        }
        Update: {
          checked_at?: string | null
          conducted_by?: string
          created_at?: string
          error?: string | null
          exam?: string
          exam_date?: string | null
          exam_syllabus_id?: string | null
          id?: string
          key_added?: boolean
          kind?: string
          lessons?: NonNullable<Json>
          mcq_test_id?: string | null
          pages?: number
          pages_done?: number
          paper_code?: string
          paper_type?: string
          published_at?: string | null
          questions_total?: number | null
          sections?: NonNullable<Json>
          series?: string
          source?: string
          status?: string
          subject?: string
          syllabus_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_papers_exam_syllabus_id_fkey"
            columns: ["exam_syllabus_id"]
            isOneToOne: false
            referencedRelation: "syllabus_exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_papers_mcq_test_id_fkey"
            columns: ["mcq_test_id"]
            isOneToOne: false
            referencedRelation: "mcq_tests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_papers_syllabus_id_fkey"
            columns: ["syllabus_id"]
            isOneToOne: false
            referencedRelation: "syllabus_exams"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_questions: {
        Row: {
          ai_check: Json | null
          also_correct: number[]
          ca: boolean | null
          correct: number | null
          created_at: string
          deleted: boolean
          difficulty: string | null
          embedding: string | null
          explanation_en: string
          explanation_general: boolean
          explanation_hi: string
          explanation_source: string
          extra_en: string
          extra_hi: string
          has_explanation: boolean | null
          id: string
          key_note: string
          marks: number | null
          master_topic_id: string | null
          match: string | null
          match_note: string | null
          matched_item: string | null
          model_answer: string
          model_source: string
          options: NonNullable<Json>
          paper_id: string
          paper_section: string
          part: string
          proof_answer: boolean
          proof_explanation: boolean
          proof_question: boolean
          q_no: number
          question_en: string
          question_hi: string
          section: string | null
          subject_section: string
          syllabus_node_id: string | null
          topic_en: string
          topic_hi: string
          unit: string
          updated_at: string
          verified: boolean
          word_limit: number | null
        }
        ComputedFields: never
        Insert: {
          ai_check?: Json | null
          also_correct?: number[]
          ca?: boolean | null
          correct?: number | null
          created_at?: string
          deleted?: boolean
          difficulty?: string | null
          embedding?: string | null
          explanation_en?: string
          explanation_general?: boolean
          explanation_hi?: string
          explanation_source?: string
          extra_en?: string
          extra_hi?: string
          has_explanation?: never
          id?: string
          key_note?: string
          marks?: number | null
          master_topic_id?: string | null
          match?: string | null
          match_note?: string | null
          matched_item?: string | null
          model_answer?: string
          model_source?: string
          options?: NonNullable<Json>
          paper_id: string
          paper_section?: string
          part?: string
          proof_answer?: boolean
          proof_explanation?: boolean
          proof_question?: boolean
          q_no: number
          question_en?: string
          question_hi?: string
          section?: string | null
          subject_section?: string
          syllabus_node_id?: string | null
          topic_en?: string
          topic_hi?: string
          unit?: string
          updated_at?: string
          verified?: boolean
          word_limit?: number | null
        }
        Update: {
          ai_check?: Json | null
          also_correct?: number[]
          ca?: boolean | null
          correct?: number | null
          created_at?: string
          deleted?: boolean
          difficulty?: string | null
          embedding?: string | null
          explanation_en?: string
          explanation_general?: boolean
          explanation_hi?: string
          explanation_source?: string
          extra_en?: string
          extra_hi?: string
          has_explanation?: never
          id?: string
          key_note?: string
          marks?: number | null
          master_topic_id?: string | null
          match?: string | null
          match_note?: string | null
          matched_item?: string | null
          model_answer?: string
          model_source?: string
          options?: NonNullable<Json>
          paper_id?: string
          paper_section?: string
          part?: string
          proof_answer?: boolean
          proof_explanation?: boolean
          proof_question?: boolean
          q_no?: number
          question_en?: string
          question_hi?: string
          section?: string | null
          subject_section?: string
          syllabus_node_id?: string | null
          topic_en?: string
          topic_hi?: string
          unit?: string
          updated_at?: string
          verified?: boolean
          word_limit?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_questions_master_topic_id_fkey"
            columns: ["master_topic_id"]
            isOneToOne: false
            referencedRelation: "master_topics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_questions_matched_item_fkey"
            columns: ["matched_item"]
            isOneToOne: false
            referencedRelation: "ca_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_questions_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "exam_papers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_questions_syllabus_node_id_fkey"
            columns: ["syllabus_node_id"]
            isOneToOne: false
            referencedRelation: "syllabus_nodes"
            referencedColumns: ["id"]
          },
        ]
      }
      flash_cards: {
        Row: {
          ai: Json | null
          app_id: string | null
          back: string
          back_hint: string
          card_order: number | null
          chunk: number | null
          created_at: string
          error: boolean
          error_type: string
          ex: NonNullable<Json>
          front: string
          history: NonNullable<Json>
          id: string
          is_revealed: boolean
          note: string
          own: NonNullable<Json>
          pos: number
          prompt: string | null
          removed: boolean
          sources: NonNullable<Json>
          topic_id: string
          updated_at: string
          variants: NonNullable<Json>
          verified: boolean
          word_key: string | null
        }
        ComputedFields: never
        Insert: {
          ai?: Json | null
          app_id?: string | null
          back?: string
          back_hint?: string
          card_order?: number | null
          chunk?: number | null
          created_at?: string
          error?: boolean
          error_type?: string
          ex?: NonNullable<Json>
          front?: string
          history?: NonNullable<Json>
          id?: string
          is_revealed?: boolean
          note?: string
          own?: NonNullable<Json>
          pos?: number
          prompt?: string | null
          removed?: boolean
          sources?: NonNullable<Json>
          topic_id: string
          updated_at?: string
          variants?: NonNullable<Json>
          verified?: boolean
          word_key?: string | null
        }
        Update: {
          ai?: Json | null
          app_id?: string | null
          back?: string
          back_hint?: string
          card_order?: number | null
          chunk?: number | null
          created_at?: string
          error?: boolean
          error_type?: string
          ex?: NonNullable<Json>
          front?: string
          history?: NonNullable<Json>
          id?: string
          is_revealed?: boolean
          note?: string
          own?: NonNullable<Json>
          pos?: number
          prompt?: string | null
          removed?: boolean
          sources?: NonNullable<Json>
          topic_id?: string
          updated_at?: string
          variants?: NonNullable<Json>
          verified?: boolean
          word_key?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "flash_cards_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "flash_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      flash_dictionary: {
        Row: {
          entry: NonNullable<Json>
          fetched_at: string
          word: string
        }
        ComputedFields: never
        Insert: {
          entry: NonNullable<Json>
          fetched_at?: string
          word: string
        }
        Update: {
          entry?: NonNullable<Json>
          fetched_at?: string
          word?: string
        }
        Relationships: []
      }
      flash_en_spell: {
        Row: {
          lower: string
          word: string
        }
        ComputedFields: never
        Insert: {
          lower: string
          word: string
        }
        Update: {
          lower?: string
          word?: string
        }
        Relationships: []
      }
      flash_enwn_synsets: {
        Row: {
          antonyms: string[]
          example: string
          gloss: string
          id: string
          loaded_at: string
          pos: string
          words: string[]
        }
        ComputedFields: never
        Insert: {
          antonyms?: string[]
          example?: string
          gloss?: string
          id: string
          loaded_at?: string
          pos: string
          words: string[]
        }
        Update: {
          antonyms?: string[]
          example?: string
          gloss?: string
          id?: string
          loaded_at?: string
          pos?: string
          words?: string[]
        }
        Relationships: []
      }
      flash_enwn_words: {
        Row: {
          lower: string
          rank: number
          synset_id: string
          word: string
        }
        ComputedFields: never
        Insert: {
          lower: string
          rank?: number
          synset_id: string
          word: string
        }
        Update: {
          lower?: string
          rank?: number
          synset_id?: string
          word?: string
        }
        Relationships: [
          {
            foreignKeyName: "flash_enwn_words_synset_id_fkey"
            columns: ["synset_id"]
            isOneToOne: false
            referencedRelation: "flash_enwn_synsets"
            referencedColumns: ["id"]
          },
        ]
      }
      flash_jobs: {
        Row: {
          created_at: string
          done: number
          error: string | null
          fails: number
          found: number
          id: string
          ids: NonNullable<Json>
          kind: string
          locked_until: string | null
          status: string
          topic_id: string
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          done?: number
          error?: string | null
          fails?: number
          found?: number
          id?: string
          ids?: NonNullable<Json>
          kind: string
          locked_until?: string | null
          status?: string
          topic_id: string
          total?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          done?: number
          error?: string | null
          fails?: number
          found?: number
          id?: string
          ids?: NonNullable<Json>
          kind?: string
          locked_until?: string | null
          status?: string
          topic_id?: string
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "flash_jobs_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "flash_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      flash_sources: {
        Row: {
          book: string
          cards: number
          context: NonNullable<Json>
          created_at: string
          done: number
          error: string | null
          id: string
          kind: string
          name: string
          pieces: NonNullable<Json>
          todos: NonNullable<Json>
          topic_id: string
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          book: string
          cards?: number
          context?: NonNullable<Json>
          created_at?: string
          done?: number
          error?: string | null
          id?: string
          kind: string
          name?: string
          pieces?: NonNullable<Json>
          todos?: NonNullable<Json>
          topic_id: string
          total?: number
          updated_at?: string
        }
        Update: {
          book?: string
          cards?: number
          context?: NonNullable<Json>
          created_at?: string
          done?: number
          error?: string | null
          id?: string
          kind?: string
          name?: string
          pieces?: NonNullable<Json>
          todos?: NonNullable<Json>
          topic_id?: string
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "flash_sources_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "flash_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      flash_spellings: {
        Row: {
          accepted: string[]
          key: string
          preferred: string | null
          rejected: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted?: string[]
          key: string
          preferred?: string | null
          rejected?: string[]
          updated_at?: string
        }
        Update: {
          accepted?: string[]
          key?: string
          preferred?: string | null
          rejected?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      flash_templates: {
        Row: {
          columns: NonNullable<Json>
          created_at: string
          examples: NonNullable<Json>
          id: string
          key: string
          language: string
          name: string
          prompt: string
          sort: number
          updated_at: string
          word_key: string
          wrong_front: boolean
        }
        ComputedFields: never
        Insert: {
          columns?: NonNullable<Json>
          created_at?: string
          examples?: NonNullable<Json>
          id?: string
          key: string
          language?: string
          name: string
          prompt?: string
          sort?: number
          updated_at?: string
          word_key?: string
          wrong_front?: boolean
        }
        Update: {
          columns?: NonNullable<Json>
          created_at?: string
          examples?: NonNullable<Json>
          id?: string
          key?: string
          language?: string
          name?: string
          prompt?: string
          sort?: number
          updated_at?: string
          word_key?: string
          wrong_front?: boolean
        }
        Relationships: []
      }
      flash_topics: {
        Row: {
          books: NonNullable<Json>
          chunks: NonNullable<Json>
          columns: NonNullable<Json>
          created_at: string
          id: string
          locked_at: string | null
          name: string
          prompt: string
          template_id: string | null
          updated_at: string
          word_key: string
        }
        ComputedFields: never
        Insert: {
          books?: NonNullable<Json>
          chunks?: NonNullable<Json>
          columns?: NonNullable<Json>
          created_at?: string
          id?: string
          locked_at?: string | null
          name: string
          prompt?: string
          template_id?: string | null
          updated_at?: string
          word_key?: string
        }
        Update: {
          books?: NonNullable<Json>
          chunks?: NonNullable<Json>
          columns?: NonNullable<Json>
          created_at?: string
          id?: string
          locked_at?: string | null
          name?: string
          prompt?: string
          template_id?: string | null
          updated_at?: string
          word_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "flash_topics_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "flash_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      flash_trash: {
        Row: {
          card: NonNullable<Json>
          deleted_at: string
          id: string
          topic_id: string
          why: string
        }
        ComputedFields: never
        Insert: {
          card: NonNullable<Json>
          deleted_at?: string
          id: string
          topic_id: string
          why?: string
        }
        Update: {
          card?: NonNullable<Json>
          deleted_at?: string
          id?: string
          topic_id?: string
          why?: string
        }
        Relationships: [
          {
            foreignKeyName: "flash_trash_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "flash_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      flash_wn_synsets: {
        Row: {
          antonyms: number[]
          example: string
          gloss: string
          id: number
          loaded_at: string
          pos: number
          words: string[]
        }
        ComputedFields: never
        Insert: {
          antonyms?: number[]
          example?: string
          gloss?: string
          id: number
          loaded_at?: string
          pos: number
          words: string[]
        }
        Update: {
          antonyms?: number[]
          example?: string
          gloss?: string
          id?: number
          loaded_at?: string
          pos?: number
          words?: string[]
        }
        Relationships: []
      }
      flash_wn_words: {
        Row: {
          loose: string
          synset_id: number
          word: string
        }
        ComputedFields: never
        Insert: {
          loose: string
          synset_id: number
          word: string
        }
        Update: {
          loose?: string
          synset_id?: number
          word?: string
        }
        Relationships: [
          {
            foreignKeyName: "flash_wn_words_synset_id_fkey"
            columns: ["synset_id"]
            isOneToOne: false
            referencedRelation: "flash_wn_synsets"
            referencedColumns: ["id"]
          },
        ]
      }
      flash_words: {
        Row: {
          loose: string
          updated_at: string
          word: string
        }
        ComputedFields: never
        Insert: {
          loose: string
          updated_at?: string
          word: string
        }
        Update: {
          loose?: string
          updated_at?: string
          word?: string
        }
        Relationships: []
      }
      flashcard_decks: {
        Row: {
          created_at: string
          description: string
          id: string
          is_public: boolean
          name: string
          order_index: number
          subject: string
          topic: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          is_public?: boolean
          name: string
          order_index?: number
          subject: string
          topic: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          is_public?: boolean
          name?: string
          order_index?: number
          subject?: string
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      flashcards: {
        Row: {
          answer: string
          created_at: string
          deck_id: string
          id: string
          image_url: string | null
          order_index: number
          prompt: string
          question: string
          sections: NonNullable<Json>
          subject: string
          topic: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          created_at?: string
          deck_id: string
          id?: string
          image_url?: string | null
          order_index?: number
          prompt: string
          question: string
          sections?: NonNullable<Json>
          subject: string
          topic: string
          updated_at?: string
        }
        Update: {
          answer?: string
          created_at?: string
          deck_id?: string
          id?: string
          image_url?: string | null
          order_index?: number
          prompt?: string
          question?: string
          sections?: NonNullable<Json>
          subject?: string
          topic?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "flashcards_deck_id_fkey"
            columns: ["deck_id"]
            isOneToOne: false
            referencedRelation: "flashcard_decks"
            referencedColumns: ["id"]
          },
        ]
      }
      gk_cards: {
        Row: {
          card: Json | null
          checked: boolean
          checks: NonNullable<Json>
          created_at: string
          day: string
          id: string
          idea: NonNullable<Json>
          image_en: string | null
          image_hi: string | null
          position: number
          proofed: boolean
          updated_at: string
          versions: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          card?: Json | null
          checked?: boolean
          checks?: NonNullable<Json>
          created_at?: string
          day: string
          id?: string
          idea: NonNullable<Json>
          image_en?: string | null
          image_hi?: string | null
          position?: number
          proofed?: boolean
          updated_at?: string
          versions?: NonNullable<Json>
        }
        Update: {
          card?: Json | null
          checked?: boolean
          checks?: NonNullable<Json>
          created_at?: string
          day?: string
          id?: string
          idea?: NonNullable<Json>
          image_en?: string | null
          image_hi?: string | null
          position?: number
          proofed?: boolean
          updated_at?: string
          versions?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "gk_cards_day_fkey"
            columns: ["day"]
            isOneToOne: false
            referencedRelation: "gk_days"
            referencedColumns: ["day"]
          },
        ]
      }
      gk_days: {
        Row: {
          caption_en: string
          caption_hi: string
          day: string
          day_no: number
          error: string | null
          ideas: NonNullable<Json>
          locked_until: string | null
          material_note: string
          notified: string[]
          posted_at: string | null
          scheduled_for: string | null
          status: string
          subject_id: string | null
          topic_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          caption_en?: string
          caption_hi?: string
          day: string
          day_no?: number
          error?: string | null
          ideas?: NonNullable<Json>
          locked_until?: string | null
          material_note?: string
          notified?: string[]
          posted_at?: string | null
          scheduled_for?: string | null
          status?: string
          subject_id?: string | null
          topic_id?: string | null
          updated_at?: string
        }
        Update: {
          caption_en?: string
          caption_hi?: string
          day?: string
          day_no?: number
          error?: string | null
          ideas?: NonNullable<Json>
          locked_until?: string | null
          material_note?: string
          notified?: string[]
          posted_at?: string | null
          scheduled_for?: string | null
          status?: string
          subject_id?: string | null
          topic_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gk_days_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "gk_subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gk_days_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "gk_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      gk_subjects: {
        Row: {
          created_at: string
          id: string
          kb_subjects: string[]
          name_en: string
          name_hi: string
          started_on: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kb_subjects?: string[]
          name_en: string
          name_hi?: string
          started_on?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          kb_subjects?: string[]
          name_en?: string
          name_hi?: string
          started_on?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      gk_topics: {
        Row: {
          created_at: string
          id: string
          name_en: string
          name_hi: string
          note: string
          position: number
          posted_on: string | null
          status: string
          subject_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name_en: string
          name_hi?: string
          note?: string
          position?: number
          posted_on?: string | null
          status?: string
          subject_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name_en?: string
          name_hi?: string
          note?: string
          position?: number
          posted_on?: string | null
          status?: string
          subject_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gk_topics_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "gk_subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      home_banners: {
        Row: {
          created_at: string
          id: string
          is_public: boolean
          order_index: number
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_public?: boolean
          order_index?: number
          storage_path: string
        }
        Update: {
          created_at?: string
          id?: string
          is_public?: boolean
          order_index?: number
          storage_path?: string
        }
        Relationships: []
      }
      home_settings: {
        Row: {
          cta_caption: string
          cta_label: string
          cta_subtitle: string
          cta_url: string
          hide_answer_writing: boolean
          hide_app_store: boolean
          hide_atlas: boolean
          hide_current_affairs: boolean
          hide_flashcards: boolean
          hide_google_play: boolean
          hide_mcq: boolean
          hide_mcq_practice: boolean
          hide_saathi: boolean
          id: number
          lock_cta: boolean
          lock_flashcards: boolean
          lock_mcq: boolean
          lock_mcq_practice: boolean
          lock_saathi: boolean
          saathi_wordnet: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cta_caption?: string
          cta_label?: string
          cta_subtitle?: string
          cta_url?: string
          hide_answer_writing?: boolean
          hide_app_store?: boolean
          hide_atlas?: boolean
          hide_current_affairs?: boolean
          hide_flashcards?: boolean
          hide_google_play?: boolean
          hide_mcq?: boolean
          hide_mcq_practice?: boolean
          hide_saathi?: boolean
          id?: number
          lock_cta?: boolean
          lock_flashcards?: boolean
          lock_mcq?: boolean
          lock_mcq_practice?: boolean
          lock_saathi?: boolean
          saathi_wordnet?: boolean
          updated_at?: string
        }
        Update: {
          cta_caption?: string
          cta_label?: string
          cta_subtitle?: string
          cta_url?: string
          hide_answer_writing?: boolean
          hide_app_store?: boolean
          hide_atlas?: boolean
          hide_current_affairs?: boolean
          hide_flashcards?: boolean
          hide_google_play?: boolean
          hide_mcq?: boolean
          hide_mcq_practice?: boolean
          hide_saathi?: boolean
          id?: number
          lock_cta?: boolean
          lock_flashcards?: boolean
          lock_mcq?: boolean
          lock_mcq_practice?: boolean
          lock_saathi?: boolean
          saathi_wordnet?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      ig_days: {
        Row: {
          caption: string
          created_at: string
          day: string
          design: string | null
          design_reason: string
          error: string | null
          locked_until: string | null
          notified: string[]
          posted_at: string | null
          scheduled_for: string | null
          status: string
          suggested: string[]
          telegram_message_id: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          caption?: string
          created_at?: string
          day: string
          design?: string | null
          design_reason?: string
          error?: string | null
          locked_until?: string | null
          notified?: string[]
          posted_at?: string | null
          scheduled_for?: string | null
          status?: string
          suggested?: string[]
          telegram_message_id?: number | null
          updated_at?: string
        }
        Update: {
          caption?: string
          created_at?: string
          day?: string
          design?: string | null
          design_reason?: string
          error?: string | null
          locked_until?: string | null
          notified?: string[]
          posted_at?: string | null
          scheduled_for?: string | null
          status?: string
          suggested?: string[]
          telegram_message_id?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      ig_words: {
        Row: {
          base: string
          card: Json | null
          checked: boolean
          checks: NonNullable<Json>
          created_at: string
          day: string
          for_day: string | null
          id: string
          image_path: string | null
          key: string
          lang: string
          own: boolean
          paper: string
          pos_hint: string
          position: number
          posted_on: string | null
          proofed: boolean
          sentence: string
          source_id: string | null
          status: string
          updated_at: string
          versions: NonNullable<Json>
          why: string
          word: string
        }
        ComputedFields: never
        Insert: {
          base?: string
          card?: Json | null
          checked?: boolean
          checks?: NonNullable<Json>
          created_at?: string
          day: string
          for_day?: string | null
          id?: string
          image_path?: string | null
          key: string
          lang: string
          own?: boolean
          paper?: string
          pos_hint?: string
          position?: number
          posted_on?: string | null
          proofed?: boolean
          sentence?: string
          source_id?: string | null
          status?: string
          updated_at?: string
          versions?: NonNullable<Json>
          why?: string
          word: string
        }
        Update: {
          base?: string
          card?: Json | null
          checked?: boolean
          checks?: NonNullable<Json>
          created_at?: string
          day?: string
          for_day?: string | null
          id?: string
          image_path?: string | null
          key?: string
          lang?: string
          own?: boolean
          paper?: string
          pos_hint?: string
          position?: number
          posted_on?: string | null
          proofed?: boolean
          sentence?: string
          source_id?: string | null
          status?: string
          updated_at?: string
          versions?: NonNullable<Json>
          why?: string
          word?: string
        }
        Relationships: []
      }
      master_topics: {
        Row: {
          created_at: string
          id: string
          level: string
          name_en: string
          name_hi: string
          parent_id: string | null
          position: number
          section: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          level?: string
          name_en?: string
          name_hi?: string
          parent_id?: string | null
          position?: number
          section: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          level?: string
          name_en?: string
          name_hi?: string
          parent_id?: string | null
          position?: number
          section?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "master_topics_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "master_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      mcq_practice_questions: {
        Row: {
          answer: number
          created_at: string
          explanation_sections: NonNullable<Json>
          id: string
          image_url: string | null
          option_1: string
          option_2: string
          option_3: string
          option_4: string
          order_index: number
          question: string
          question_ext: string
          test_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer: number
          created_at?: string
          explanation_sections?: NonNullable<Json>
          id?: string
          image_url?: string | null
          option_1: string
          option_2: string
          option_3: string
          option_4: string
          order_index?: number
          question: string
          question_ext?: string
          test_id: string
          updated_at?: string
        }
        Update: {
          answer?: number
          created_at?: string
          explanation_sections?: NonNullable<Json>
          id?: string
          image_url?: string | null
          option_1?: string
          option_2?: string
          option_3?: string
          option_4?: string
          order_index?: number
          question?: string
          question_ext?: string
          test_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mcq_practice_questions_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "mcq_practice_tests"
            referencedColumns: ["id"]
          },
        ]
      }
      mcq_practice_tests: {
        Row: {
          created_at: string
          description: string
          from_atlas: boolean
          from_papers: boolean
          id: string
          is_public: boolean
          name: string
          order_index: number
          subject: string
          topic: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          from_atlas?: boolean
          from_papers?: boolean
          id?: string
          is_public?: boolean
          name: string
          order_index?: number
          subject?: string
          topic?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          from_atlas?: boolean
          from_papers?: boolean
          id?: string
          is_public?: boolean
          name?: string
          order_index?: number
          subject?: string
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      mcq_questions: {
        Row: {
          answer: number
          created_at: string
          explanation_sections: NonNullable<Json>
          id: string
          image_url: string | null
          option_1: string
          option_2: string
          option_3: string
          option_4: string
          order_index: number
          question: string
          question_ext: string
          test_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer: number
          created_at?: string
          explanation_sections?: NonNullable<Json>
          id?: string
          image_url?: string | null
          option_1: string
          option_2: string
          option_3: string
          option_4: string
          order_index?: number
          question: string
          question_ext?: string
          test_id: string
          updated_at?: string
        }
        Update: {
          answer?: number
          created_at?: string
          explanation_sections?: NonNullable<Json>
          id?: string
          image_url?: string | null
          option_1?: string
          option_2?: string
          option_3?: string
          option_4?: string
          order_index?: number
          question?: string
          question_ext?: string
          test_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mcq_questions_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "mcq_tests"
            referencedColumns: ["id"]
          },
        ]
      }
      mcq_tests: {
        Row: {
          created_at: string
          description: string
          duration_seconds: number
          id: string
          is_public: boolean
          name: string
          order_index: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          duration_seconds?: number
          id?: string
          is_public?: boolean
          name: string
          order_index?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          duration_seconds?: number
          id?: string
          is_public?: boolean
          name?: string
          order_index?: number
          updated_at?: string
        }
        Relationships: []
      }
      notes_books: {
        Row: {
          cover: NonNullable<Json>
          created_at: string
          front: NonNullable<Json>
          id: string
          section: string
          stage: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cover?: NonNullable<Json>
          created_at?: string
          front?: NonNullable<Json>
          id?: string
          section: string
          stage: string
          updated_at?: string
        }
        Update: {
          cover?: NonNullable<Json>
          created_at?: string
          front?: NonNullable<Json>
          id?: string
          section?: string
          stage?: string
          updated_at?: string
        }
        Relationships: []
      }
      notes_drafts: {
        Row: {
          book_id: string
          content: NonNullable<Json>
          passages: NonNullable<Json>
          status: string
          topic_id: string
          updated_at: string
          versions: NonNullable<Json>
          written_at: string
        }
        ComputedFields: never
        Insert: {
          book_id: string
          content?: NonNullable<Json>
          passages?: NonNullable<Json>
          status?: string
          topic_id: string
          updated_at?: string
          versions?: NonNullable<Json>
          written_at?: string
        }
        Update: {
          book_id?: string
          content?: NonNullable<Json>
          passages?: NonNullable<Json>
          status?: string
          topic_id?: string
          updated_at?: string
          versions?: NonNullable<Json>
          written_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notes_drafts_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "notes_books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notes_drafts_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "master_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      notes_topic_plans: {
        Row: {
          book_id: string
          checked_at: string
          coverage: string
          map: Json | null
          missing: string
          sig: string
          sources: NonNullable<Json>
          topic_id: string
          upload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          book_id: string
          checked_at?: string
          coverage?: string
          map?: Json | null
          missing?: string
          sig?: string
          sources?: NonNullable<Json>
          topic_id: string
          upload?: NonNullable<Json>
        }
        Update: {
          book_id?: string
          checked_at?: string
          coverage?: string
          map?: Json | null
          missing?: string
          sig?: string
          sources?: NonNullable<Json>
          topic_id?: string
          upload?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "notes_topic_plans_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "notes_books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notes_topic_plans_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "master_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_sessions_daily: {
        Row: {
          day: string
          kind: string
          n: number
        }
        ComputedFields: never
        Insert: {
          day: string
          kind: string
          n?: number
        }
        Update: {
          day?: string
          kind?: string
          n?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          first_name: string | null
          id: string
          language_code: string | null
          last_name: string | null
          photo_url: string | null
          telegram_id: number
          updated_at: string
          user_id: string | null
          username: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          first_name?: string | null
          id?: string
          language_code?: string | null
          last_name?: string | null
          photo_url?: string | null
          telegram_id: number
          updated_at?: string
          user_id?: string | null
          username?: string | null
        }
        Update: {
          created_at?: string
          first_name?: string | null
          id?: string
          language_code?: string | null
          last_name?: string | null
          photo_url?: string | null
          telegram_id?: number
          updated_at?: string
          user_id?: string | null
          username?: string | null
        }
        Relationships: []
      }
      ras_syllabus_topics: {
        Row: {
          embedding: string | null
          id: string
          paper: string
          part: string
          topic: string
          unit_id: string
          unit_title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          embedding?: string | null
          id: string
          paper: string
          part: string
          topic: string
          unit_id: string
          unit_title: string
          updated_at?: string
        }
        Update: {
          embedding?: string | null
          id?: string
          paper?: string
          part?: string
          topic?: string
          unit_id?: string
          unit_title?: string
          updated_at?: string
        }
        Relationships: []
      }
      saathi_answer_cache: {
        Row: {
          answer: string
          channel: string
          created_at: string
          english_query: string | null
          followups: NonNullable<Json>
          hits: number
          kb_version: number
          key: string
          last_hit_at: string | null
          meta: Json | null
          question: string
          sources: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          answer: string
          channel: string
          created_at?: string
          english_query?: string | null
          followups?: NonNullable<Json>
          hits?: number
          kb_version: number
          key: string
          last_hit_at?: string | null
          meta?: Json | null
          question: string
          sources?: NonNullable<Json>
        }
        Update: {
          answer?: string
          channel?: string
          created_at?: string
          english_query?: string | null
          followups?: NonNullable<Json>
          hits?: number
          kb_version?: number
          key?: string
          last_hit_at?: string | null
          meta?: Json | null
          question?: string
          sources?: NonNullable<Json>
        }
        Relationships: []
      }
      saathi_answer_formats: {
        Row: {
          enabled: boolean
          marks: number
          updated_at: string
          word_limit: number
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          marks: number
          updated_at?: string
          word_limit: number
        }
        Update: {
          enabled?: boolean
          marks?: number
          updated_at?: string
          word_limit?: number
        }
        Relationships: []
      }
      saathi_blueprint_scores: {
        Row: {
          answer_id: string
          blueprint_id: string | null
          created_at: string
          generated: string
          id: string
          scores: NonNullable<Json>
          total: number
          word_count: number
        }
        ComputedFields: never
        Insert: {
          answer_id: string
          blueprint_id?: string | null
          created_at?: string
          generated: string
          id?: string
          scores: NonNullable<Json>
          total: number
          word_count?: number
        }
        Update: {
          answer_id?: string
          blueprint_id?: string | null
          created_at?: string
          generated?: string
          id?: string
          scores?: NonNullable<Json>
          total?: number
          word_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "saathi_blueprint_scores_answer_id_fkey"
            columns: ["answer_id"]
            isOneToOne: false
            referencedRelation: "saathi_model_answers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saathi_blueprint_scores_blueprint_id_fkey"
            columns: ["blueprint_id"]
            isOneToOne: false
            referencedRelation: "saathi_blueprints"
            referencedColumns: ["id"]
          },
        ]
      }
      saathi_blueprints: {
        Row: {
          answer_ids: string[]
          created_at: string
          directive: string
          guide: string
          id: string
          locked: boolean
          marks: number
          sample_count: number
          stats: Json | null
          status: string
          tips: NonNullable<Json>
          unit: string
          version: number
        }
        ComputedFields: never
        Insert: {
          answer_ids?: string[]
          created_at?: string
          directive: string
          guide: string
          id?: string
          locked?: boolean
          marks: number
          sample_count?: number
          stats?: Json | null
          status?: string
          tips?: NonNullable<Json>
          unit?: string
          version: number
        }
        Update: {
          answer_ids?: string[]
          created_at?: string
          directive?: string
          guide?: string
          id?: string
          locked?: boolean
          marks?: number
          sample_count?: number
          stats?: Json | null
          status?: string
          tips?: NonNullable<Json>
          unit?: string
          version?: number
        }
        Relationships: []
      }
      saathi_chat_history: {
        Row: {
          content: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      saathi_eval_questions: {
        Row: {
          created_at: string
          expected_document: string
          id: string
          last_english_query: string | null
          last_passed: boolean | null
          last_rank: number | null
          last_run_at: string | null
          question: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expected_document: string
          id?: string
          last_english_query?: string | null
          last_passed?: boolean | null
          last_rank?: number | null
          last_run_at?: string | null
          question: string
        }
        Update: {
          created_at?: string
          expected_document?: string
          id?: string
          last_english_query?: string | null
          last_passed?: boolean | null
          last_rank?: number | null
          last_run_at?: string | null
          question?: string
        }
        Relationships: []
      }
      saathi_feedback: {
        Row: {
          answer: string
          created_at: string
          id: string
          question: string
          rating: number
          sources: string[]
        }
        ComputedFields: never
        Insert: {
          answer: string
          created_at?: string
          id?: string
          question: string
          rating: number
          sources?: string[]
        }
        Update: {
          answer?: string
          created_at?: string
          id?: string
          question?: string
          rating?: number
          sources?: string[]
        }
        Relationships: []
      }
      saathi_kb_version: {
        Row: {
          id: number
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          id?: number
          updated_at?: string
          version?: number
        }
        Update: {
          id?: number
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      saathi_knowledge: {
        Row: {
          chunk_index: number | null
          content: string
          content_hash: string | null
          created_at: string
          embedding: string | null
          fts_vector: unknown
          id: string
          language: string | null
          medium: string
          parent_id: string | null
          source: string | null
          source_file: string | null
          source_markdown: string | null
          subject: string
          title: string
          topic: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chunk_index?: number | null
          content: string
          content_hash?: never
          created_at?: string
          embedding?: string | null
          fts_vector?: never
          id?: string
          language?: string | null
          medium?: string
          parent_id?: string | null
          source?: string | null
          source_file?: string | null
          source_markdown?: string | null
          subject: string
          title: string
          topic?: string | null
          updated_at?: string
        }
        Update: {
          chunk_index?: number | null
          content?: string
          content_hash?: never
          created_at?: string
          embedding?: string | null
          fts_vector?: never
          id?: string
          language?: string | null
          medium?: string
          parent_id?: string | null
          source?: string | null
          source_file?: string | null
          source_markdown?: string | null
          subject?: string
          title?: string
          topic?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "saathi_knowledge_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "saathi_knowledge"
            referencedColumns: ["id"]
          },
        ]
      }
      saathi_knowledge_gaps: {
        Row: {
          ask_count: number
          created_at: string
          id: string
          last_asked_at: string
          question: string
          question_key: string
        }
        ComputedFields: never
        Insert: {
          ask_count?: number
          created_at?: string
          id?: string
          last_asked_at?: string
          question: string
          question_key: string
        }
        Update: {
          ask_count?: number
          created_at?: string
          id?: string
          last_asked_at?: string
          question?: string
          question_key?: string
        }
        Relationships: []
      }
      saathi_model_answers: {
        Row: {
          analysis: Json | null
          analysis_error: string | null
          answer: string
          created_at: string
          directive: string
          embedding: string | null
          exam: string
          holdout: boolean
          id: string
          marks: number
          paper: string | null
          question: string
          source: string | null
          subject: string | null
          topic_id: string | null
          unit: string | null
          updated_at: string
          word_count: number
          year: number | null
        }
        ComputedFields: never
        Insert: {
          analysis?: Json | null
          analysis_error?: string | null
          answer: string
          created_at?: string
          directive?: string
          embedding?: string | null
          exam?: string
          holdout?: boolean
          id?: string
          marks: number
          paper?: string | null
          question: string
          source?: string | null
          subject?: string | null
          topic_id?: string | null
          unit?: string | null
          updated_at?: string
          word_count?: number
          year?: number | null
        }
        Update: {
          analysis?: Json | null
          analysis_error?: string | null
          answer?: string
          created_at?: string
          directive?: string
          embedding?: string | null
          exam?: string
          holdout?: boolean
          id?: string
          marks?: number
          paper?: string | null
          question?: string
          source?: string | null
          subject?: string | null
          topic_id?: string | null
          unit?: string | null
          updated_at?: string
          word_count?: number
          year?: number | null
        }
        Relationships: []
      }
      saathi_rate_limits: {
        Row: {
          hits: number
          key: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          hits?: number
          key: string
          window_start?: string
        }
        Update: {
          hits?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      syllabus_exams: {
        Row: {
          archived: boolean
          body: string
          created_at: string
          error: string | null
          id: string
          mode: string
          name: string
          notified_on: string | null
          pages: number
          pages_done: number
          paper_days: string | null
          scheme: Json | null
          stage: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          body?: string
          created_at?: string
          error?: string | null
          id?: string
          mode?: string
          name: string
          notified_on?: string | null
          pages?: number
          pages_done?: number
          paper_days?: string | null
          scheme?: Json | null
          stage?: string
          status?: string
          updated_at?: string
        }
        Update: {
          archived?: boolean
          body?: string
          created_at?: string
          error?: string | null
          id?: string
          mode?: string
          name?: string
          notified_on?: string | null
          pages?: number
          pages_done?: number
          paper_days?: string | null
          scheme?: Json | null
          stage?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      syllabus_links: {
        Row: {
          created_at: string
          node_id: string
          topic_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          node_id: string
          topic_id: string
        }
        Update: {
          created_at?: string
          node_id?: string
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "syllabus_links_node_id_fkey"
            columns: ["node_id"]
            isOneToOne: false
            referencedRelation: "syllabus_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "syllabus_links_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "master_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      syllabus_nodes: {
        Row: {
          created_at: string
          exam_id: string
          id: string
          kind: string
          marks: number | null
          page: number | null
          position: number
          section: string
          text_en: string
          text_hi: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exam_id: string
          id?: string
          kind?: string
          marks?: number | null
          page?: number | null
          position?: number
          section?: string
          text_en?: string
          text_hi?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          exam_id?: string
          id?: string
          kind?: string
          marks?: number | null
          page?: number | null
          position?: number
          section?: string
          text_en?: string
          text_hi?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "syllabus_nodes_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "syllabus_exams"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      ai_usage_add: {
        Args: {
          p_cache_read: number
          p_cache_write: number
          p_input: number
          p_label: string
          p_model: string
          p_output: number
        }
        Returns: undefined
      }
      atlas_usage_bump: { Args: { p_rows: Json }; Returns: undefined }
      aw_assign_invoice: {
        Args: { p_series: string; p_sub: string }
        Returns: string
      }
      aw_claim_coupon: {
        Args: { p_coupon: string; p_limit: boolean; p_user: string }
        Returns: string
      }
      aw_forget_user: { Args: { p_user: string }; Returns: undefined }
      aw_send_daily: {
        Args: {
          p_copy: string
          p_count: number
          p_limit: number
          p_pages: number
          p_parts: Json
          p_path: string
          p_since: string
          p_user: string
        }
        Returns: string
      }
      aw_unclaim_coupon: {
        Args: { p_coupon: string; p_user: string }
        Returns: undefined
      }
      aw_use_coupon: {
        Args: { p_coupon: string; p_limit: boolean }
        Returns: boolean
      }
      bot_auto_reply_hit: { Args: { reply_id: string }; Returns: undefined }
      bot_check_add_photo: {
        Args: { p_chat_id: number; p_max: number; p_photo: Json }
        Returns: number
      }
      bot_claim_broadcast: {
        Args: { lock_seconds?: number }
        Returns: {
          blocked: number
          buttons: NonNullable<Json>
          created_at: string
          cursor: number | null
          failed: number
          finished_at: string | null
          id: string
          locked_until: string | null
          media_type: string | null
          media_url: string | null
          scheduled_at: string
          segment: NonNullable<Json>
          sent: number
          started_at: string | null
          status: string
          text: string
          total: number
        }[]
        SetofOptions: {
          from: "*"
          to: "bot_broadcasts"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      bot_copy_add_file: {
        Args: { p_chat_id: number; p_file: Json; p_max: number }
        Returns: number
      }
      bot_daily_quiz_answer: {
        Args: { p_chat_id: number; p_option: number; p_poll_id: string }
        Returns: {
          best_streak: number
          chat_id: number
          created_at: string
          enabled: boolean
          lang: string | null
          last_done_date: string | null
          last_sent_date: string | null
          quiz: Json | null
          revision: Json | null
          send_hour: number
          streak: number
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "bot_daily_quiz"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      bot_daily_quiz_claim: {
        Args: { p_chat_id: number; p_today: string }
        Returns: boolean
      }
      bot_segment_count: { Args: { segment: Json }; Returns: number }
      bot_segment_users: {
        Args: { after_chat_id: number; max_rows: number; segment: Json }
        Returns: {
          chat_id: number
        }[]
      }
      bot_stats: { Args: { days?: number }; Returns: Json }
      ca_claim_due_issue: {
        Args: Record<PropertyKey, never>
        Returns: {
          approved_at: string | null
          caption: string | null
          caption_hi: string | null
          created_at: string
          design: Json | null
          error: string | null
          id: string
          item_count: number
          kind: string
          pdf_path: string | null
          pdf_path_hi: string | null
          pdf_url: string | null
          pdf_url_hi: string | null
          period: string
          posted_at: string | null
          scheduled_for: string | null
          status: string
          telegram_message_id: number | null
          telegram_message_id_hi: number | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "ca_issues"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      ca_claim_run: {
        Args: { p_seconds?: number }
        Returns: {
          backfill_id: string | null
          discovered: string[]
          error: string | null
          finished_at: string | null
          id: string
          issue_date: string
          locked_until: string | null
          mode: string
          notified: boolean
          sites: string[] | null
          started_at: string
          started_by: string
          status: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "ca_runs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      ca_similar_items: {
        Args: {
          p_count?: number
          p_embedding: string
          p_exclude?: string
          p_from: string
          p_to: string
        }
        Returns: {
          headline: string
          id: string
          issue_date: string
          similarity: number
        }[]
      }
      exam_questions_near: {
        Args: { p_count?: number; p_embedding: string }
        Returns: {
          id: string
          similarity: number
        }[]
      }
      exam_similar_items: {
        Args: {
          p_count?: number
          p_embedding: string
          p_from: string
          p_to: string
        }
        Returns: {
          id: string
          similarity: number
        }[]
      }
      flash_en_lookup: {
        Args: { p_lower: string[] }
        Returns: {
          lower: string
          src: string
          word: string
        }[]
      }
      flash_wn_lookup: {
        Args: { p_loose: string[]; p_words: string[] }
        Returns: {
          loose: string
          word: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_knowledge_gap: {
        Args: { gap_question: string }
        Returns: undefined
      }
      match_saathi_chunks: {
        Args: {
          match_count?: number
          query_embedding: string
          query_text: string
          subject_filters?: string[]
        }
        Returns: {
          content: string
          id: string
          keyword_score: number
          language: string
          medium: string
          similarity: number
          source: string
          source_file: string
          subject: string
          title: string
          topic: string
          vector_score: number
        }[]
      }
      match_saathi_hybrid: {
        Args: {
          match_count?: number
          query_embedding: string
          query_text: string
          subject_filter?: string
        }
        Returns: {
          content: string
          id: string
          similarity: number
          source_file: string
          subject: string
          title: string
        }[]
      }
      match_saathi_knowledge: {
        Args: {
          match_count?: number
          query_embedding: string
          subject_filter?: string
        }
        Returns: {
          content: string
          id: string
          similarity: number
          subject: string
          title: string
        }[]
      }
      mfa_satisfied: { Args: Record<PropertyKey, never>; Returns: boolean }
      practice_session_count: { Args: { p_kind: string }; Returns: undefined }
      saathi_cache_get: {
        Args: { p_channel: string; p_question: string; p_subjects: string[] }
        Returns: {
          answer: string
          channel: string
          created_at: string
          english_query: string | null
          followups: NonNullable<Json>
          hits: number
          kb_version: number
          key: string
          last_hit_at: string | null
          meta: Json | null
          question: string
          sources: NonNullable<Json>
        }[]
        SetofOptions: {
          from: "*"
          to: "saathi_answer_cache"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      saathi_cache_key: {
        Args: { p_channel: string; p_question: string; p_subjects: string[] }
        Returns: string
      }
      saathi_cache_put: {
        Args: {
          p_answer: string
          p_channel: string
          p_english_query: string
          p_followups: Json
          p_meta?: Json
          p_question: string
          p_sources: Json
          p_subjects: string[]
        }
        Returns: undefined
      }
      saathi_consume_rate_limit: {
        Args: { max_hits: number; rl_key: string; window_seconds: number }
        Returns: boolean
      }
      saathi_detect_language: { Args: { t: string }; Returns: string }
      saathi_find_duplicate_chunks: {
        Args: { contents: string[]; exclude_parent?: string }
        Returns: {
          matches: number
          parent_id: string
          title: string
        }[]
      }
      saathi_health: {
        Args: Record<PropertyKey, never>
        Returns: {
          avg_chars: number
          chunk_count: number
          created_at: string
          duplicate_chunks: number
          english_chunks: number
          has_source: boolean
          hindi_chunks: number
          id: string
          is_legacy: boolean
          max_chars: number
          medium: string
          missing_embeddings: number
          oversized_chunks: number
          subject: string
          tiny_chunks: number
          title: string
          topic: string
        }[]
      }
      saathi_mains_context: {
        Args: {
          p_count?: number
          p_directive: string
          p_embedding: string
          p_marks: number
          p_min_topic?: number
        }
        Returns: Json
      }
      saathi_nearest_syllabus_topic: {
        Args: { p_embedding: string }
        Returns: Json
      }
      saathi_normalize_question: { Args: { q: string }; Returns: string }
      saathi_release_rate_limit: {
        Args: { rl_key: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin"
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
      app_role: ["admin"],
    },
  },
} as const
