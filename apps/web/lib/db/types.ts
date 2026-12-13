export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      batches: {
        Row: { id: string; brand_id: string; partner_id: string; processor_id: string; material_category: Database["public"]["Enums"]["material_category"]; status: Database["public"]["Enums"]["batch_status"]; dispatched_at: string | null; received_at: string | null; closed_at: string | null; is_demo: boolean; created_at: string; updated_at: string };
        Insert: { id?: string; brand_id: string; partner_id: string; processor_id: string; material_category: Database["public"]["Enums"]["material_category"]; status?: Database["public"]["Enums"]["batch_status"]; dispatched_at?: string | null; received_at?: string | null; closed_at?: string | null; is_demo?: boolean; created_at?: string; updated_at?: string };
        Update: Partial<Database["public"]["Tables"]["batches"]["Row"]>; Relationships: [
          { foreignKeyName: "batches_brand_id_fkey"; columns: ["brand_id"]; isOneToOne: false; referencedRelation: "organizations"; referencedColumns: ["id"] },
          { foreignKeyName: "batches_partner_id_fkey"; columns: ["partner_id"]; isOneToOne: false; referencedRelation: "organizations"; referencedColumns: ["id"] },
          { foreignKeyName: "batches_processor_id_fkey"; columns: ["processor_id"]; isOneToOne: false; referencedRelation: "organizations"; referencedColumns: ["id"] },
        ];
      };
      batch_items: {
        Row: { batch_id: string; claim_id: string; created_at: string }; Insert: { batch_id: string; claim_id: string; created_at?: string }; Update: Partial<Database["public"]["Tables"]["batch_items"]["Row"]>; Relationships: [
          { foreignKeyName: "batch_items_batch_id_fkey"; columns: ["batch_id"]; isOneToOne: false; referencedRelation: "batches"; referencedColumns: ["id"] },
          { foreignKeyName: "batch_items_claim_id_fkey"; columns: ["claim_id"]; isOneToOne: true; referencedRelation: "claims"; referencedColumns: ["id"] },
        ];
      };
      recovery_evidence: {
        Row: { id: string; batch_id: string; processor_user_id: string; private_path: string; sha256: string; created_at: string };
        Insert: { id?: string; batch_id: string; processor_user_id: string; private_path: string; sha256: string; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["recovery_evidence"]["Row"]>; Relationships: [
          { foreignKeyName: "recovery_evidence_batch_id_fkey"; columns: ["batch_id"]; isOneToOne: false; referencedRelation: "batches"; referencedColumns: ["id"] },
          { foreignKeyName: "recovery_evidence_processor_user_id_fkey"; columns: ["processor_user_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
      recovery_events: {
        Row: { id: string; batch_id: string; processor_user_id: string; event_type: "RECEIPT" | "OUTCOME"; received_weight_g: number | null; recovered_weight_g: number | null; residual_weight_g: number | null; evidence_id: string; evidence_path: string; reason: string | null; recorded_at: string };
        Insert: { id?: string; batch_id: string; processor_user_id: string; event_type: "RECEIPT" | "OUTCOME"; received_weight_g?: number | null; recovered_weight_g?: number | null; residual_weight_g?: number | null; evidence_id: string; evidence_path: string; reason?: string | null; recorded_at?: string };
        Update: Partial<Database["public"]["Tables"]["recovery_events"]["Row"]>; Relationships: [
          { foreignKeyName: "recovery_events_batch_id_fkey"; columns: ["batch_id"]; isOneToOne: false; referencedRelation: "batches"; referencedColumns: ["id"] },
          { foreignKeyName: "recovery_events_processor_user_id_fkey"; columns: ["processor_user_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "recovery_events_evidence_id_fkey"; columns: ["evidence_id"]; isOneToOne: false; referencedRelation: "recovery_evidence"; referencedColumns: ["id"] },
        ];
      };
      verifications: {
        Row: { id: string; claim_id: string; partner_user_id: string; point_id: string; result: "ACCEPTED" | "REJECTED"; measured_weight_g: number | null; material_confirmed: Database["public"]["Enums"]["material_category"] | null; physical_checked: boolean; reason: string | null; verified_at: string };
        Insert: { id?: string; claim_id: string; partner_user_id: string; point_id: string; result: "ACCEPTED" | "REJECTED"; measured_weight_g?: number | null; material_confirmed?: Database["public"]["Enums"]["material_category"] | null; physical_checked: boolean; reason?: string | null; verified_at?: string };
        Update: Partial<Database["public"]["Tables"]["verifications"]["Row"]>;
        Relationships: [
          { foreignKeyName: "verifications_claim_id_fkey"; columns: ["claim_id"]; isOneToOne: true; referencedRelation: "claims"; referencedColumns: ["id"] },
          { foreignKeyName: "verifications_partner_user_id_fkey"; columns: ["partner_user_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "verifications_point_id_fkey"; columns: ["point_id"]; isOneToOne: false; referencedRelation: "collection_points"; referencedColumns: ["id"] },
        ];
      };
      audit_events: {
        Row: { id: string; entity_type: string; entity_id: string; actor_id: string; actor_org_id: string | null; action: string; old_status: string | null; new_status: string | null; metadata: Json; created_at: string };
        Insert: { id?: string; entity_type: string; entity_id: string; actor_id: string; actor_org_id?: string | null; action: string; old_status?: string | null; new_status?: string | null; metadata?: Json; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["audit_events"]["Row"]>;
        Relationships: [
          { foreignKeyName: "audit_events_actor_id_fkey"; columns: ["actor_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "audit_events_actor_org_id_fkey"; columns: ["actor_org_id"]; isOneToOne: false; referencedRelation: "organizations"; referencedColumns: ["id"] },
        ];
      };
      idempotency_requests: {
        Row: { actor_id: string; operation: string; key: string; request_hash: string; response: Json; created_at: string };
        Insert: { actor_id: string; operation: string; key: string; request_hash: string; response: Json; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["idempotency_requests"]["Row"]>;
        Relationships: [{ foreignKeyName: "idempotency_requests_actor_id_fkey"; columns: ["actor_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] }];
      };
      dropoff_tokens: {
        Row: { id: string; claim_id: string; token_hash: string; expires_at: string; used_at: string | null; revoked_at: string | null; created_at: string };
        ComputedFields: never;
        Insert: { id?: string; claim_id: string; token_hash: string; expires_at: string; used_at?: string | null; revoked_at?: string | null; created_at?: string };
        Update: { id?: string; claim_id?: string; token_hash?: string; expires_at?: string; used_at?: string | null; revoked_at?: string | null; created_at?: string };
        Relationships: [{ foreignKeyName: "dropoff_tokens_claim_id_fkey"; columns: ["claim_id"]; isOneToOne: false; referencedRelation: "claims"; referencedColumns: ["id"] }];
      };
      campaign_rates: {
        Row: {
          campaign_id: string;
          consumer_cost_rp: number;
          created_at: string;
          effective_at: string;
          ends_at: string | null;
          id: string;
          partner_fee_rp: number;
          platform_fee_rp: number;
          points_award: number;
          processor_fee_rp: number;
          product_id: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          campaign_id: string;
          consumer_cost_rp: number;
          created_at?: string;
          effective_at: string;
          ends_at?: string | null;
          id?: string;
          partner_fee_rp: number;
          platform_fee_rp: number;
          points_award: number;
          processor_fee_rp: number;
          product_id: string;
          version: number;
        };
        Update: {
          campaign_id?: string;
          consumer_cost_rp?: number;
          created_at?: string;
          effective_at?: string;
          ends_at?: string | null;
          id?: string;
          partner_fee_rp?: number;
          platform_fee_rp?: number;
          points_award?: number;
          processor_fee_rp?: number;
          product_id?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "campaign_rates_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaign_funding_reconciliation";
            referencedColumns: ["campaign_id"];
          },
          {
            foreignKeyName: "campaign_rates_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "campaign_rates_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "catalog_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "campaign_rates_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      campaigns: {
        Row: {
          brand_id: string;
          committed_rp: number;
          created_at: string;
          funded_rp: number;
          id: string;
          name: string;
          status: Database["public"]["Enums"]["campaign_status"];
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          brand_id: string;
          committed_rp?: number;
          created_at?: string;
          funded_rp?: number;
          id?: string;
          name: string;
          status?: Database["public"]["Enums"]["campaign_status"];
          updated_at?: string;
          version?: number;
        };
        Update: {
          brand_id?: string;
          committed_rp?: number;
          created_at?: string;
          funded_rp?: number;
          id?: string;
          name?: string;
          status?: Database["public"]["Enums"]["campaign_status"];
          updated_at?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "campaigns_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      collection_points: {
        Row: {
          active: boolean;
          address: string;
          created_at: string;
          id: string;
          is_demo: boolean;
          name: string;
          partner_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          address: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          name: string;
          partner_id: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          address?: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          name?: string;
          partner_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "collection_points_partner_id_fkey";
            columns: ["partner_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      ledger_entries: {
        Row: {
          amount_points: number;
          amount_rp: number;
          beneficiary_org_id: string | null;
          beneficiary_user_id: string | null;
          campaign_id: string | null;
          claim_id: string | null;
          created_at: string;
          direction: Database["public"]["Enums"]["ledger_direction"];
          event_key: string;
          event_type: Database["public"]["Enums"]["ledger_event_type"];
          id: string;
          idempotency_key: string | null;
          reversal_of: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_points?: number;
          amount_rp?: number;
          beneficiary_org_id?: string | null;
          beneficiary_user_id?: string | null;
          campaign_id?: string | null;
          claim_id?: string | null;
          created_at?: string;
          direction: Database["public"]["Enums"]["ledger_direction"];
          event_key: string;
          event_type: Database["public"]["Enums"]["ledger_event_type"];
          id?: string;
          idempotency_key?: string | null;
          reversal_of?: string | null;
        };
        Update: {
          amount_points?: number;
          amount_rp?: number;
          beneficiary_org_id?: string | null;
          beneficiary_user_id?: string | null;
          campaign_id?: string | null;
          claim_id?: string | null;
          created_at?: string;
          direction?: Database["public"]["Enums"]["ledger_direction"];
          event_key?: string;
          event_type?: Database["public"]["Enums"]["ledger_event_type"];
          id?: string;
          idempotency_key?: string | null;
          reversal_of?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ledger_entries_beneficiary_org_id_fkey";
            columns: ["beneficiary_org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ledger_entries_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaign_funding_reconciliation";
            referencedColumns: ["campaign_id"];
          },
          {
            foreignKeyName: "ledger_entries_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ledger_entries_reversal_of_fkey";
            columns: ["reversal_of"];
            isOneToOne: false;
            referencedRelation: "ledger_entries";
            referencedColumns: ["id"];
          },
                  {
            foreignKeyName: "ledger_entries_claim_fk";
            columns: ["claim_id"];
            isOneToOne: false;
            referencedRelation: "claims";
            referencedColumns: ["id"];
          },
        ];
      };
      memberships: {
        Row: {
          created_at: string;
          org_id: string;
          role: Database["public"]["Enums"]["membership_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          org_id: string;
          role: Database["public"]["Enums"]["membership_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          org_id?: string;
          role?: Database["public"]["Enums"]["membership_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "memberships_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organizations: {
        Row: {
          active: boolean;
          created_at: string;
          id: string;
          is_demo: boolean;
          name: string;
          type: Database["public"]["Enums"]["org_type"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          name: string;
          type: Database["public"]["Enums"]["org_type"];
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          name?: string;
          type?: Database["public"]["Enums"]["org_type"];
          updated_at?: string;
        };
        Relationships: [];
      };
      organization_applications: {
        Row: { id: string; applicant_user_id: string; type: Database["public"]["Enums"]["application_type"]; org_name: string; city: string | null; contact_name: string; contact_phone: string | null; note: string | null; evidence_path: string | null; evidence_sha256: string | null; status: Database["public"]["Enums"]["application_status"]; reviewer_id: string | null; review_reason: string | null; created_org_id: string | null; reviewed_at: string | null; created_at: string; updated_at: string };
        Insert: { id?: string; applicant_user_id: string; type: Database["public"]["Enums"]["application_type"]; org_name: string; city?: string | null; contact_name: string; contact_phone?: string | null; note?: string | null; evidence_path?: string | null; evidence_sha256?: string | null; status?: Database["public"]["Enums"]["application_status"]; reviewer_id?: string | null; review_reason?: string | null; created_org_id?: string | null; reviewed_at?: string | null; created_at?: string; updated_at?: string };
        Update: Partial<Database["public"]["Tables"]["organization_applications"]["Row"]>; Relationships: [
          { foreignKeyName: "organization_applications_applicant_user_id_fkey"; columns: ["applicant_user_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "organization_applications_created_org_id_fkey"; columns: ["created_org_id"]; isOneToOne: false; referencedRelation: "organizations"; referencedColumns: ["id"] },
        ];
      };
      point_assignments: {
        Row: {
          created_at: string;
          point_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          point_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          point_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "point_assignments_point_id_fkey";
            columns: ["point_id"];
            isOneToOne: false;
            referencedRelation: "collection_points";
            referencedColumns: ["id"];
          },
        ];
      };
      products: {
        Row: {
          brand_id: string;
          created_at: string;
          eligible: boolean;
          form: string;
          id: string;
          material_catalog: NonNullable<Json>;
          material_category: Database["public"]["Enums"]["material_category"];
          name: string;
          reference_weight_g: number | null;
          sku: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          brand_id: string;
          created_at?: string;
          eligible?: boolean;
          form: string;
          id?: string;
          material_catalog?: NonNullable<Json>;
          material_category: Database["public"]["Enums"]["material_category"];
          name: string;
          reference_weight_g?: number | null;
          sku: string;
          updated_at?: string;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          eligible?: boolean;
          form?: string;
          id?: string;
          material_catalog?: NonNullable<Json>;
          material_category?: Database["public"]["Enums"]["material_category"];
          name?: string;
          reference_weight_g?: number | null;
          sku?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "products_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          city: string | null;
          created_at: string;
          display_name: string;
          id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          city?: string | null;
          created_at?: string;
          display_name: string;
          id: string;
          updated_at?: string;
        };
        Update: {
          city?: string | null;
          created_at?: string;
          display_name?: string;
          id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      staff_roles: {
        Row: {
          created_at: string;
          role: Database["public"]["Enums"]["staff_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          role: Database["public"]["Enums"]["staff_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          role?: Database["public"]["Enums"]["staff_role"];
          user_id?: string;
        };
        Relationships: [];
      };
          claim_images: {
        Row: {
          capture_source: Database["public"]["Enums"]["capture_source"];
          captured_at: string;
          claim_id: string;
          created_at: string;
          id: string;
          phash: string | null;
          private_path: string;
          "sha256": string;
        };
        ComputedFields: never;
        Insert: {
          capture_source: Database["public"]["Enums"]["capture_source"];
          captured_at?: string;
          claim_id: string;
          created_at?: string;
          id?: string;
          phash?: string | null;
          private_path: string;
          "sha256": string;
        };
        Update: {
          capture_source?: Database["public"]["Enums"]["capture_source"];
          captured_at?: string;
          claim_id?: string;
          created_at?: string;
          id?: string;
          phash?: string | null;
          private_path?: string;
          "sha256"?: string;
        };
        Relationships: [
          {
            foreignKeyName: "claim_images_claim_id_fkey";
            columns: ["claim_id"];
            isOneToOne: true;
            referencedRelation: "claims";
            referencedColumns: ["id"];
          }
        ];
      };
      claims: {
        Row: {
          campaign_rate_id: string | null;
          consumer_id: string;
          created_at: string;
          expires_at: string | null;
          id: string;
          is_demo: boolean;
          point_id: string;
          product_id: string | null;
          rate_snapshot: Json | null;
          status: Database["public"]["Enums"]["claim_status"];
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          campaign_rate_id?: string | null;
          consumer_id: string;
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          is_demo?: boolean;
          point_id: string;
          product_id?: string | null;
          rate_snapshot?: Json | null;
          status?: Database["public"]["Enums"]["claim_status"];
          updated_at?: string;
          version?: number;
        };
        Update: {
          campaign_rate_id?: string | null;
          consumer_id?: string;
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          is_demo?: boolean;
          point_id?: string;
          product_id?: string | null;
          rate_snapshot?: Json | null;
          status?: Database["public"]["Enums"]["claim_status"];
          updated_at?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "claims_campaign_rate_id_fkey";
            columns: ["campaign_rate_id"];
            isOneToOne: false;
            referencedRelation: "campaign_rates";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "claims_consumer_id_fkey";
            columns: ["consumer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "claims_point_id_fkey";
            columns: ["point_id"];
            isOneToOne: false;
            referencedRelation: "collection_points";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "claims_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "catalog_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "claims_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          }
        ];
      };
      vision_results: {
        Row: {
          candidates: NonNullable<Json>;
          claim_id: string;
          confidence: number | null;
          created_at: string;
          decision: Database["public"]["Enums"]["vision_decision"];
          id: string;
          model_version: string | null;
          reasons: NonNullable<Json>;
          reviewed_by: string | null;
          source: Database["public"]["Enums"]["vision_source"];
        };
        ComputedFields: never;
        Insert: {
          candidates?: NonNullable<Json>;
          claim_id: string;
          confidence?: number | null;
          created_at?: string;
          decision: Database["public"]["Enums"]["vision_decision"];
          id?: string;
          model_version?: string | null;
          reasons: NonNullable<Json>;
          reviewed_by?: string | null;
          source: Database["public"]["Enums"]["vision_source"];
        };
        Update: {
          candidates?: NonNullable<Json>;
          claim_id?: string;
          confidence?: number | null;
          created_at?: string;
          decision?: Database["public"]["Enums"]["vision_decision"];
          id?: string;
          model_version?: string | null;
          reasons?: NonNullable<Json>;
          reviewed_by?: string | null;
          source?: Database["public"]["Enums"]["vision_source"];
        };
        Relationships: [
          {
            foreignKeyName: "vision_results_claim_id_fkey";
            columns: ["claim_id"];
            isOneToOne: false;
            referencedRelation: "claims";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "vision_results_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
      rewards: {
        Row: { id: string; title: string; description: string; category: Database["public"]["Enums"]["reward_category"]; badge: string | null; points_cost: number; sort_order: number; active: boolean; is_demo: boolean; created_at: string; updated_at: string };
        Insert: { id?: string; title: string; description: string; category: Database["public"]["Enums"]["reward_category"]; badge?: string | null; points_cost: number; sort_order?: number; active?: boolean; is_demo?: boolean; created_at?: string; updated_at?: string };
        Update: Partial<Database["public"]["Tables"]["rewards"]["Row"]>; Relationships: [];
      };
      reward_redemptions: {
        Row: { id: string; reward_id: string; consumer_id: string; points_debit: number; voucher_code: string | null; status: string; is_demo: boolean; created_at: string };
        Insert: { id?: string; reward_id: string; consumer_id: string; points_debit: number; voucher_code?: string | null; status?: string; is_demo?: boolean; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["reward_redemptions"]["Row"]>; Relationships: [
          { foreignKeyName: "reward_redemptions_reward_id_fkey"; columns: ["reward_id"]; isOneToOne: false; referencedRelation: "rewards"; referencedColumns: ["id"] },
          { foreignKeyName: "reward_redemptions_consumer_id_fkey"; columns: ["consumer_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
    };
    Views: {
      campaign_funding_reconciliation: {
        Row: {
          available_rp: number | null;
          brand_id: string;
          campaign_id: string;
          committed_rp: number;
          funded_rp: number;
          is_reconciled: boolean | null;
          ledger_funding_rp: number | null;
          status: Database["public"]["Enums"]["campaign_status"];
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "campaigns_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      catalog_products: {
        Row: {
          brand_name: string;
          form: string;
          id: string;
          material_category: Database["public"]["Enums"]["material_category"];
          name: string;
          reference_weight_g: number | null;
          sku: string;
        };
        ComputedFields: never;
        Relationships: [];
      };
    };
    Functions: {
      create_batch: { Args: { p_claim_ids: string[]; p_processor_id: string | null; p_idempotency_key: string }; Returns: Json };
      dispatch_batch: { Args: { p_batch_id: string; p_idempotency_key: string }; Returns: Json };
      receive_batch: { Args: { p_batch_id: string; p_received_weight_g: number; p_evidence_id: string; p_reason: string | null; p_idempotency_key: string }; Returns: Json };
      record_outcome: { Args: { p_batch_id: string; p_recovered_weight_g: number; p_residual_weight_g: number; p_evidence_id: string; p_reason: string | null; p_idempotency_key: string }; Returns: Json };
      get_batch: { Args: { p_batch_id: string }; Returns: Json };
      get_brand_metrics: { Args: { p_from: string; p_to: string; p_product?: string | null; p_material?: Database["public"]["Enums"]["material_category"] | null; p_point?: string | null }; Returns: Json };
      list_brand_batches: { Args: { p_from: string; p_to: string; p_product?: string | null; p_material?: Database["public"]["Enums"]["material_category"] | null; p_point?: string | null; p_status?: Database["public"]["Enums"]["batch_status"] | null; p_limit?: number; p_before?: string | null; p_before_id?: string | null }; Returns: Json };
      get_brand_batch: { Args: { p_id: string }; Returns: Json };
      append_campaign_rate: { Args: { p_campaign_id: string; p_product_id: string; p_expected_version: number; p_points_award: number; p_consumer_cost_rp: number; p_partner_fee_rp: number; p_processor_fee_rp: number; p_platform_fee_rp: number; p_effective_at: string; p_idempotency_key: string }; Returns: Json };
      fund_demo_campaign: { Args: { p_campaign_id: string; p_amount_rp: number; p_idempotency_key: string }; Returns: Json };
      list_brand_finance: { Args: { p_kind: string; p_from?: string | null; p_to?: string | null; p_campaign?: string | null; p_event?: Database["public"]["Enums"]["ledger_event_type"] | null; p_entity?: string | null; p_limit?: number; p_before?: string | null; p_before_id?: string | null }; Returns: Json };
      get_brand_report: { Args: { p_from: string; p_to: string; p_product?: string | null; p_material?: Database["public"]["Enums"]["material_category"] | null; p_point?: string | null }; Returns: Json };
      list_batches: { Args: { p_scope: string; p_limit: number; p_before_created_at: string | null; p_before_id: string | null }; Returns: Json };
      list_partner_receipts: { Args: { p_result: Database["public"]["Enums"]["verification_result"] | null; p_unbatched: boolean | null; p_from: string | null; p_to: string | null; p_limit: number; p_before_verified_at: string | null; p_before_id: string | null }; Returns: Json };
      partner_processor_options: { Args: Record<string, never>; Returns: Json };
      get_partner_batch: { Args: { p_batch_id: string }; Returns: Json };
      list_admin_claims: { Args: { p_status: Database["public"]["Enums"]["claim_status"] | null; p_from: string | null; p_to: string | null; p_limit: number; p_before_created_at: string | null; p_before_id: string | null }; Returns: Json };
      list_admin_users: { Args: { p_limit: number; p_before_created_at: string | null; p_before_id: string | null }; Returns: Json };
      list_admin_organizations: { Args: { p_limit: number; p_before_created_at: string | null; p_before_id: string | null }; Returns: Json };
      list_admin_audit: { Args: { p_from: string | null; p_to: string | null; p_entity: string | null; p_limit: number; p_before_created_at: string | null; p_before_id: string | null }; Returns: Json };
      set_org_active: { Args: { p_org_id: string; p_active: boolean; p_idempotency_key: string }; Returns: Json };
      submit_organization_application: { Args: { p_type: Database["public"]["Enums"]["application_type"]; p_org_name: string; p_city: string | null; p_contact_name: string; p_contact_phone: string | null; p_note: string | null; p_evidence_path: string | null; p_evidence_sha256: string | null }; Returns: Json };
      list_admin_applications: { Args: { p_status: Database["public"]["Enums"]["application_status"] | null; p_limit: number; p_before_created_at: string | null; p_before_id: string | null }; Returns: Json };
      review_organization_application: { Args: { p_application_id: string; p_decision: string; p_reason: string; p_idempotency_key: string }; Returns: Json };
      consume_batch_request_slot: { Args: { p_operation: string }; Returns: boolean };
      register_recovery_evidence: { Args: { p_batch_id: string; p_private_path: string }; Returns: Json };
      accept_claim: { Args: { p_claim_id: string; p_token_hash: string; p_measured_weight_g: number; p_material_confirmed: Database["public"]["Enums"]["material_category"]; p_physical_checked: boolean; p_idempotency_key: string }; Returns: Json };
      reject_claim: { Args: { p_claim_id: string; p_token_hash: string; p_reason: string; p_idempotency_key: string }; Returns: Json };
      confirm_claim: { Args: { p_claim_id: string; p_candidate_id: string; p_token_hash: string }; Returns: Json };
      reissue_dropoff_token: { Args: { p_claim_id: string; p_token_hash: string }; Returns: Json };
      consumer_wallet: { Args: Record<string, never>; Returns: Json };
      redeem_reward: { Args: { p_reward_id: string; p_key: string }; Returns: Json };
      lookup_dropoff: { Args: { p_token_hash: string }; Returns: Json };
      begin_claim_identification: { Args: { p_claim_id: string }; Returns: Json };
      record_vision_result: {
        Args: { p_claim_id: string; p_consumer_id: string; p_lease_id: string; p_expected_version: number; p_result: Json };
        Returns: Json;
      };
      review_claim: {
        Args: { p_claim_id: string; p_decision: string; p_product_id: string | null; p_reason: string };
        Returns: Json;
      };
      has_staff_role: {
        Args: { allowed_roles: Database["public"]["Enums"]["staff_role"][] };
        Returns: boolean;
      };
      is_active_org: {
        Args: { expected_type: Database["public"]["Enums"]["org_type"]; target_org_id: string };
        Returns: boolean;
      };
      is_org_member: {
        Args: {
          allowed_roles?: Database["public"]["Enums"]["membership_role"][];
          target_org_id: string;
        };
        Returns: boolean;
      };
          consume_claim_request_slot: {
        Args: {
          p_operation: string;
        };
        Returns: boolean;
      };
      create_claim: {
        Args: {
          p_capture_source: Database["public"]["Enums"]["capture_source"];
          p_point_id: string;
          p_private_path: string;
        };
        Returns: Json;
      };
    };
    Enums: {
      batch_status: "OPEN" | "IN_TRANSIT" | "RECEIVED" | "RECOVERED" | "PARTIALLY_RECOVERED" | "NOT_RECOVERED";
      reward_category: "BEAUTY_SKINCARE" | "LIFESTYLE" | "CASH_OUT" | "GREEN_IMPACT";
      recovery_event_type: "RECEIPT" | "OUTCOME";
      verification_result: "ACCEPTED" | "REJECTED";
      campaign_status: "DRAFT" | "ACTIVE" | "PAUSED" | "CLOSED";
      ledger_direction: "CREDIT" | "DEBIT";
      ledger_event_type:
        | "CONSUMER_POINTS_CREDIT"
        | "CONSUMER_COST_EARNED"
        | "PARTNER_FEE_EARNED"
        | "PROCESSOR_FEE_RESERVED"
        | "PLATFORM_FEE_EARNED"
        | "PROCESSOR_RESERVE_RELEASE"
        | "PROCESSOR_FEE_EARNED"
        | "DEMO_FUNDING"
        | "REWARD_POINTS_DEBIT"
        | "CORRECTION";
      material_category:
        | "GLASS"
        | "PET"
        | "HDPE"
        | "PP"
        | "PMMA"
        | "ALUMINIUM"
        | "MIXED"
        | "UNKNOWN";
      membership_role: "BRAND" | "PARTNER";
org_type: "BRAND" | "PARTNER";
        application_type: "BRAND" | "PARTNER";
        application_status: "PENDING" | "APPROVED" | "REJECTED";
        staff_role: "ADMIN";
          capture_source: "CAMERA" | "MANUAL_REVIEW";
      claim_status: "SCANNED" | "AWAITING_CONFIRMATION" | "REVIEW_REQUIRED" | "READY_FOR_DROPOFF" | "COLLECTED" | "IN_TRANSIT" | "RECEIVED_BY_PROCESSOR" | "PROCESSING_COMPLETED" | "RECOVERED" | "NOT_RECOVERED" | "REJECTED" | "EXPIRED";
      vision_decision: "SUGGEST" | "REVIEW" | "APPROVE" | "REJECT";
      vision_source: "VISION_MODEL" | "MANUAL_REVIEW";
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
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      batch_status: ["OPEN", "IN_TRANSIT", "RECEIVED", "RECOVERED", "PARTIALLY_RECOVERED", "NOT_RECOVERED"],
      recovery_event_type: ["RECEIPT", "OUTCOME"],
      verification_result: ["ACCEPTED", "REJECTED"],
      campaign_status: ["DRAFT", "ACTIVE", "PAUSED", "CLOSED"],
      ledger_direction: ["CREDIT", "DEBIT"],
      ledger_event_type: [
        "CONSUMER_POINTS_CREDIT",
        "CONSUMER_COST_EARNED",
        "PARTNER_FEE_EARNED",
        "PROCESSOR_FEE_RESERVED",
        "PLATFORM_FEE_EARNED",
        "PROCESSOR_RESERVE_RELEASE",
        "PROCESSOR_FEE_EARNED",
        "DEMO_FUNDING",
        "REWARD_POINTS_DEBIT",
        "CORRECTION",
      ],
      material_category: ["GLASS", "PET", "HDPE", "PP", "PMMA", "ALUMINIUM", "MIXED", "UNKNOWN"],
      membership_role: ["BRAND", "PARTNER"],
      org_type: ["BRAND", "PARTNER"],
        application_type: ["BRAND", "PARTNER"],
        application_status: ["PENDING", "APPROVED", "REJECTED"],
        staff_role: ["ADMIN"],
          capture_source: ["CAMERA", "MANUAL_REVIEW"],
      claim_status: ["SCANNED", "AWAITING_CONFIRMATION", "REVIEW_REQUIRED", "READY_FOR_DROPOFF", "COLLECTED", "IN_TRANSIT", "RECEIVED_BY_PROCESSOR", "PROCESSING_COMPLETED", "RECOVERED", "NOT_RECOVERED", "REJECTED", "EXPIRED"],
      vision_decision: ["SUGGEST", "REVIEW", "APPROVE", "REJECT"],
      vision_source: ["VISION_MODEL", "MANUAL_REVIEW"],
    },
  },
} as const;
