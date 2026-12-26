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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      asset_disposals: {
        Row: {
          asset_id: string
          buyer_name: string | null
          disposal_type: string
          disposed_at: string
          id: string
          notes: string | null
          sale_price_idr: number
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          buyer_name?: string | null
          disposal_type: string
          disposed_at: string
          id?: string
          notes?: string | null
          sale_price_idr?: number
        }
        Update: {
          asset_id?: string
          buyer_name?: string | null
          disposal_type?: string
          disposed_at?: string
          id?: string
          notes?: string | null
          sale_price_idr?: number
        }
        Relationships: [
          {
            foreignKeyName: "asset_disposals_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_documents: {
        Row: {
          asset_id: string
          doc_type: string
          id: string
          storage_path: string
          uploaded_at: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          doc_type: string
          id?: string
          storage_path: string
          uploaded_at?: string
        }
        Update: {
          asset_id?: string
          doc_type?: string
          id?: string
          storage_path?: string
          uploaded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "asset_documents_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
        ]
      }
      assets: {
        Row: {
          acquired_at: string
          category: string
          created_at: string
          id: string
          making_fee_idr: number
          name: string
          notes: string | null
          purchase_price_idr: number
          seller_name: string | null
          status: string
          storage_location_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acquired_at: string
          category: string
          created_at?: string
          id?: string
          making_fee_idr?: number
          name: string
          notes?: string | null
          purchase_price_idr?: number
          seller_name?: string | null
          status?: string
          storage_location_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          acquired_at?: string
          category?: string
          created_at?: string
          id?: string
          making_fee_idr?: number
          name?: string
          notes?: string | null
          purchase_price_idr?: number
          seller_name?: string | null
          status?: string
          storage_location_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assets_storage_location_id_fkey"
            columns: ["storage_location_id"]
            isOneToOne: false
            referencedRelation: "storage_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      gold_details: {
        Row: {
          asset_id: string
          brand: string | null
          buyback_basis: string
          gold_color: string | null
          gross_weight_g: number
          has_receipt: boolean
          invoice_number: string | null
          is_daily_wear: boolean
          jewelry_type: string | null
          karat_label: string | null
          net_gold_weight_g: number
          packaging_intact: boolean
          production_year: number | null
          purity_pct: number
          serial_number: string | null
          series: string | null
          shop_buyback_cut_idr: number | null
          shop_buyback_cut_pct: number | null
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          brand?: string | null
          buyback_basis?: string
          gold_color?: string | null
          gross_weight_g: number
          has_receipt?: boolean
          invoice_number?: string | null
          is_daily_wear?: boolean
          jewelry_type?: string | null
          karat_label?: string | null
          net_gold_weight_g: number
          packaging_intact?: boolean
          production_year?: number | null
          purity_pct: number
          serial_number?: string | null
          series?: string | null
          shop_buyback_cut_idr?: number | null
          shop_buyback_cut_pct?: number | null
        }
        Update: {
          asset_id?: string
          brand?: string | null
          buyback_basis?: string
          gold_color?: string | null
          gross_weight_g?: number
          has_receipt?: boolean
          invoice_number?: string | null
          is_daily_wear?: boolean
          jewelry_type?: string | null
          karat_label?: string | null
          net_gold_weight_g?: number
          packaging_intact?: boolean
          production_year?: number | null
          purity_pct?: number
          serial_number?: string | null
          series?: string | null
          shop_buyback_cut_idr?: number | null
          shop_buyback_cut_pct?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "gold_details_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: true
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
        ]
      }
      gold_price_snapshots: {
        Row: {
          buyback_price_idr: number
          denomination_g: number | null
          fetched_at: string
          id: number
          price_date: string
          sell_price_idr: number | null
          source: string
        }
        ComputedFields: never
        Insert: {
          buyback_price_idr: number
          denomination_g?: number | null
          fetched_at?: string
          id?: never
          price_date: string
          sell_price_idr?: number | null
          source: string
        }
        Update: {
          buyback_price_idr?: number
          denomination_g?: number | null
          fetched_at?: string
          id?: never
          price_date?: string
          sell_price_idr?: number | null
          source?: string
        }
        Relationships: []
      }
      price_alerts: {
        Row: {
          created_at: string;
          denomination_g: number | null;
          direction: string;
          id: string;
          is_active: boolean;
          last_triggered_at: string | null;
          source: string;
          target_buyback_idr: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          denomination_g?: number | null;
          direction?: string;
          id?: string;
          is_active?: boolean;
          last_triggered_at?: string | null;
          source: string;
          target_buyback_idr: number;
          user_id: string;
        };
        Update: {
          created_at?: string;
          denomination_g?: number | null;
          direction?: string;
          id?: string;
          is_active?: boolean;
          last_triggered_at?: string | null;
          source?: string;
          target_buyback_idr?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "price_alerts_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      subscriptions: {
        Row: {
          created_at: string;
          current_period_end: string | null;
          plan: string;
          provider: string | null;
          provider_ref: string | null;
          status: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          current_period_end?: string | null;
          plan?: string;
          provider?: string | null;
          provider_ref?: string | null;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          current_period_end?: string | null;
          plan?: string;
          provider?: string | null;
          provider_ref?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "subscriptions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      storage_locations: {
        Row: {
          created_at: string
          id: string
          name: string
          note: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          note?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          note?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "storage_locations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          created_at: string
          default_jewelry_cut_idr: number | null
          default_jewelry_cut_pct: number
          default_no_receipt_cut_idr: number | null
          default_no_receipt_cut_pct: number
          email: string
          id: string
          manual_24k_buyback_idr: number | null
          preferred_currency: string
          privacy_mode_default: boolean
          zakat_enabled: boolean
          zakat_exclude_daily_wear: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_jewelry_cut_idr?: number | null
          default_jewelry_cut_pct?: number
          default_no_receipt_cut_idr?: number | null
          default_no_receipt_cut_pct?: number
          email: string
          id: string
          manual_24k_buyback_idr?: number | null
          preferred_currency?: string
          privacy_mode_default?: boolean
          zakat_enabled?: boolean
          zakat_exclude_daily_wear?: boolean
        }
        Update: {
          created_at?: string
          default_jewelry_cut_idr?: number | null
          default_jewelry_cut_pct?: number
          default_no_receipt_cut_idr?: number | null
          default_no_receipt_cut_pct?: number
          email?: string
          id?: string
          manual_24k_buyback_idr?: number | null
          preferred_currency?: string
          privacy_mode_default?: boolean
          zakat_enabled?: boolean
          zakat_exclude_daily_wear?: boolean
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
      [_ in never]: never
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
    Enums: {},
  },
} as const

