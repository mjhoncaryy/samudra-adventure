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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      basecamps: {
        Row: {
          address: string
          id: number
          is_active: boolean
          lat: number
          lng: number
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          address: string
          id?: never
          is_active?: boolean
          lat: number
          lng: number
          name: string
          slug: string
        }
        Update: {
          address?: string
          id?: never
          is_active?: boolean
          lat?: number
          lng?: number
          name?: string
          slug?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          id: number
          name: string
          slug: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          id?: never
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          id?: never
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      order_items: {
        Row: {
          id: string
          kind: string
          line_total: number
          nights: number
          order_id: string
          product_name: string
          quantity: number
          unit_price: number
          variant_id: string
          variant_name: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          kind: string
          line_total: number
          nights: number
          order_id: string
          product_name: string
          quantity: number
          unit_price: number
          variant_id: string
          variant_name: string
        }
        Update: {
          id?: string
          kind?: string
          line_total?: number
          nights?: number
          order_id?: string
          product_name?: string
          quantity?: number
          unit_price?: number
          variant_id?: string
          variant_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          amount_due_at_pickup: number
          amount_due_now: number
          basecamp_id: number
          created_at: string
          customer_name: string
          customer_phone: string
          delivery_address: string | null
          delivery_distance_km: number | null
          delivery_fee: number
          delivery_lat: number | null
          delivery_lng: number | null
          delivery_notes: string | null
          expires_at: string
          fulfillment: string
          id: string
          nights: number
          order_number: string
          paid_at: string | null
          payment_plan: string
          pickup_at: string
          rental_subtotal: number
          return_at: string
          sale_subtotal: number
          status: string
          terms_accepted_at: string
          total: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_due_at_pickup: number
          amount_due_now: number
          basecamp_id: number
          created_at?: string
          customer_name: string
          customer_phone: string
          delivery_address?: string | null
          delivery_distance_km?: number | null
          delivery_fee?: number
          delivery_lat?: number | null
          delivery_lng?: number | null
          delivery_notes?: string | null
          expires_at: string
          fulfillment: string
          id?: string
          nights: number
          order_number: string
          paid_at?: string | null
          payment_plan: string
          pickup_at: string
          rental_subtotal: number
          return_at: string
          sale_subtotal: number
          status?: string
          terms_accepted_at: string
          total: number
          user_id: string
        }
        Update: {
          amount_due_at_pickup?: number
          amount_due_now?: number
          basecamp_id?: number
          created_at?: string
          customer_name?: string
          customer_phone?: string
          delivery_address?: string | null
          delivery_distance_km?: number | null
          delivery_fee?: number
          delivery_lat?: number | null
          delivery_lng?: number | null
          delivery_notes?: string | null
          expires_at?: string
          fulfillment?: string
          id?: string
          nights?: number
          order_number?: string
          paid_at?: string | null
          payment_plan?: string
          pickup_at?: string
          rental_subtotal?: number
          return_at?: string
          sale_subtotal?: number
          status?: string
          terms_accepted_at?: string
          total?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_basecamp_id_fkey"
            columns: ["basecamp_id"]
            isOneToOne: false
            referencedRelation: "basecamps"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          acquirer: string | null
          amount: number
          created_at: string
          expires_at: string | null
          gateway_order_id: string | null
          id: string
          method: string
          order_id: string
          provider: string
          qr_string: string | null
          qr_url: string | null
          reference: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acquirer?: string | null
          amount: number
          created_at?: string
          expires_at?: string | null
          gateway_order_id?: string | null
          id?: string
          method?: string
          order_id: string
          provider?: string
          qr_string?: string | null
          qr_url?: string | null
          reference: string
          status?: string
          updated_at?: string
        }
        Update: {
          acquirer?: string | null
          amount?: number
          created_at?: string
          expires_at?: string | null
          gateway_order_id?: string | null
          id?: string
          method?: string
          order_id?: string
          provider?: string
          qr_string?: string | null
          qr_url?: string | null
          reference?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          id: string
          image_path: string | null
          is_active: boolean
          name: string
          product_id: string
          sort_order: number
          stock: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          image_path?: string | null
          is_active?: boolean
          name: string
          product_id: string
          sort_order?: number
          stock?: number
        }
        Update: {
          id?: string
          image_path?: string | null
          is_active?: boolean
          name?: string
          product_id?: string
          sort_order?: number
          stock?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          category_id: number
          compare_at_price: number | null
          created_at: string
          description: string | null
          id: string
          image_path: string | null
          includes: string | null
          is_active: boolean
          kind: string
          name: string
          notes: string | null
          price: number
          price_note: string | null
          slug: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          category_id: number
          compare_at_price?: number | null
          created_at?: string
          description?: string | null
          id?: string
          image_path?: string | null
          includes?: string | null
          is_active?: boolean
          kind?: string
          name: string
          notes?: string | null
          price: number
          price_note?: string | null
          slug: string
          sort_order?: number
        }
        Update: {
          category_id?: number
          compare_at_price?: number | null
          created_at?: string
          description?: string | null
          id?: string
          image_path?: string | null
          includes?: string | null
          is_active?: boolean
          kind?: string
          name?: string
          notes?: string | null
          price?: number
          price_note?: string | null
          slug?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          phone: string | null
          role: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name: string
          id: string
          phone?: string | null
          role?: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          phone?: string | null
          role?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      confirm_gateway_payment: {
        Args: {
          p_acquirer?: string
          p_amount: number
          p_gateway_order_id?: string
          p_order_id: string
          p_paid_at?: string
          p_provider: string
          p_reference: string
        }
        Returns: string
      }
      create_order: { Args: { p_payload: Json }; Returns: string }
      get_availability: {
        Args: { p_from: string; p_to: string }
        Returns: {
          available: number
          variant_id: string
        }[]
      }
      mark_gateway_payment_terminal: {
        Args: {
          p_order_id: string
          p_order_status: string
          p_payment_status: string
          p_reference?: string
        }
        Returns: string
      }
      simulate_payment: {
        Args: { p_method: string; p_order_id: string }
        Returns: undefined
      }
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
