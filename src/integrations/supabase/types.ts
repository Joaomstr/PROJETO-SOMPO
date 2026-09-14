export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15";
  };
  public: {
    Tables: {
      checkins_condutor: {
        Row: {
          acao: string;
          condutor: string;
          em: string;
          equipamento_id: string;
          id: string;
          observacao: string;
          user_id: string | null;
        };
        Insert: {
          acao: string;
          condutor?: string;
          em?: string;
          equipamento_id?: string;
          id?: string;
          observacao?: string;
          user_id?: string | null;
        };
        Update: {
          acao?: string;
          condutor?: string;
          em?: string;
          equipamento_id?: string;
          id?: string;
          observacao?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      clientes: {
        Row: {
          apolice: string;
          ativo: boolean;
          created_at: string;
          id: string;
          nome: string;
          segmento: string;
          updated_at: string;
        };
        Insert: {
          apolice?: string;
          ativo?: boolean;
          created_at?: string;
          id?: string;
          nome: string;
          segmento?: string;
          updated_at?: string;
        };
        Update: {
          apolice?: string;
          ativo?: boolean;
          created_at?: string;
          id?: string;
          nome?: string;
          segmento?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      equipamentos: {
        Row: {
          ano: number | null;
          ativo: boolean;
          condutor: string;
          created_at: string;
          fazenda_id: string;
          id: string;
          modelo: string;
          nome: string;
          tipo: string;
          updated_at: string;
          valor_segurado_brl: number;
        };
        Insert: {
          ano?: number | null;
          ativo?: boolean;
          condutor?: string;
          created_at?: string;
          fazenda_id: string;
          id?: string;
          modelo?: string;
          nome: string;
          tipo?: string;
          updated_at?: string;
          valor_segurado_brl?: number;
        };
        Update: {
          ano?: number | null;
          ativo?: boolean;
          condutor?: string;
          created_at?: string;
          fazenda_id?: string;
          id?: string;
          modelo?: string;
          nome?: string;
          tipo?: string;
          updated_at?: string;
          valor_segurado_brl?: number;
        };
        Relationships: [];
      };
      fazendas: {
        Row: {
          area_ha: number;
          ativo: boolean;
          cliente_id: string;
          created_at: string;
          id: string;
          lat: number;
          lon: number;
          municipio: string;
          nome: string;
          uf: string;
          updated_at: string;
        };
        Insert: {
          area_ha?: number;
          ativo?: boolean;
          cliente_id: string;
          created_at?: string;
          id?: string;
          lat: number;
          lon: number;
          municipio?: string;
          nome: string;
          uf?: string;
          updated_at?: string;
        };
        Update: {
          area_ha?: number;
          ativo?: boolean;
          cliente_id?: string;
          created_at?: string;
          id?: string;
          lat?: number;
          lon?: number;
          municipio?: string;
          nome?: string;
          uf?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      alertas_campo: {
        Row: {
          atualizado_em: string;
          classificacao: string | null;
          contexto: string;
          criado_em: string;
          degradado: boolean;
          codigo_falha_can: string | null;
          device_id: string;
          eixo: string;
          equipamento_id: string;
          estado: string;
          fazenda_id: string;
          id: string;
          origem: string;
          recomendacao: string;
          severidade: string;
          titulo: string;
        };
        Insert: {
          atualizado_em?: string;
          classificacao?: string | null;
          codigo_falha_can?: string | null;
          contexto?: string;
          criado_em?: string;
          degradado?: boolean;
          device_id?: string;
          eixo?: string;
          equipamento_id?: string;
          estado?: string;
          fazenda_id?: string;
          id?: string;
          origem?: string;
          recomendacao?: string;
          severidade?: string;
          titulo: string;
        };
        Update: {
          atualizado_em?: string;
          classificacao?: string | null;
          codigo_falha_can?: string | null;
          contexto?: string;
          criado_em?: string;
          degradado?: boolean;
          device_id?: string;
          eixo?: string;
          equipamento_id?: string;
          estado?: string;
          fazenda_id?: string;
          id?: string;
          origem?: string;
          recomendacao?: string;
          severidade?: string;
          titulo?: string;
        };
        Relationships: [];
      };
      auditoria: {
        Row: {
          ator: string;
          chave: string;
          dados_sinteticos: boolean;
          em: string;
          entidade: string;
          entidade_id: string;
          id: string;
          insumos: Json | null;
          origem: string;
          perfil: string;
          resumo: string;
          saidas: Json | null;
          tipo: string;
        };
        Insert: {
          ator?: string;
          chave: string;
          dados_sinteticos?: boolean;
          em?: string;
          entidade?: string;
          entidade_id?: string;
          id?: string;
          insumos?: Json | null;
          origem?: string;
          perfil?: string;
          resumo?: string;
          saidas?: Json | null;
          tipo: string;
        };
        Update: {
          ator?: string;
          chave?: string;
          dados_sinteticos?: boolean;
          em?: string;
          entidade?: string;
          entidade_id?: string;
          id?: string;
          insumos?: Json | null;
          origem?: string;
          perfil?: string;
          resumo?: string;
          saidas?: Json | null;
          tipo?: string;
        };
        Relationships: [];
      };
      configuracao_integracoes: {
        Row: {
          ativo: boolean;
          categoria: string;
          chave: string;
          created_at: string;
          id: string;
          rotulo: string;
          ultimo_teste_detalhe: string | null;
          ultimo_teste_em: string | null;
          ultimo_teste_latencia_ms: number | null;
          ultimo_teste_status: string | null;
          updated_at: string;
          valor: Json;
        };
        Insert: {
          ativo?: boolean;
          categoria?: string;
          chave: string;
          created_at?: string;
          id?: string;
          rotulo?: string;
          ultimo_teste_detalhe?: string | null;
          ultimo_teste_em?: string | null;
          ultimo_teste_latencia_ms?: number | null;
          ultimo_teste_status?: string | null;
          updated_at?: string;
          valor?: Json;
        };
        Update: {
          ativo?: boolean;
          categoria?: string;
          chave?: string;
          created_at?: string;
          id?: string;
          rotulo?: string;
          ultimo_teste_detalhe?: string | null;
          ultimo_teste_em?: string | null;
          ultimo_teste_latencia_ms?: number | null;
          ultimo_teste_status?: string | null;
          updated_at?: string;
          valor?: Json;
        };
        Relationships: [];
      };
      dispositivos_campo: {
        Row: {
          pressao_bar_max: number | null;
          pressao_bar_min: number | null;
          pressao_v_max: number | null;
          pressao_v_min: number | null;
          apelido: string;
          ativo: boolean;
          created_at: string;
          device_id: string;
          equipamento_id: string;
          fazenda_id: string;
          firmware: string;
          id: string;
          intervalo_reporte_s: number;
          modelo_hardware: string;
          provisionado_em: string;
          tem_can: boolean;
          tem_gps: boolean;
          tem_mecanica: boolean;
          token_hash: string | null;
          token_prefixo: string | null;
          ultima_bateria_v: number | null;
          ultimo_contato: string | null;
        };
        Insert: {
          pressao_bar_max?: number | null;
          pressao_bar_min?: number | null;
          pressao_v_max?: number | null;
          pressao_v_min?: number | null;
          apelido?: string;
          ativo?: boolean;
          created_at?: string;
          device_id: string;
          equipamento_id?: string;
          fazenda_id?: string;
          firmware?: string;
          id?: string;
          intervalo_reporte_s?: number;
          modelo_hardware?: string;
          provisionado_em?: string;
          tem_can?: boolean;
          tem_gps?: boolean;
          tem_mecanica?: boolean;
          token_hash?: string | null;
          token_prefixo?: string | null;
          ultima_bateria_v?: number | null;
          ultimo_contato?: string | null;
        };
        Update: {
          pressao_bar_max?: number | null;
          pressao_bar_min?: number | null;
          pressao_v_max?: number | null;
          pressao_v_min?: number | null;
          apelido?: string;
          ativo?: boolean;
          created_at?: string;
          device_id?: string;
          equipamento_id?: string;
          fazenda_id?: string;
          firmware?: string;
          id?: string;
          intervalo_reporte_s?: number;
          modelo_hardware?: string;
          provisionado_em?: string;
          tem_can?: boolean;
          tem_gps?: boolean;
          tem_mecanica?: boolean;
          token_hash?: string | null;
          token_prefixo?: string | null;
          ultima_bateria_v?: number | null;
          ultimo_contato?: string | null;
        };
        Relationships: [];
      };
      eventos_telemetria: {
        Row: {
          accel_x_g: number | null;
          accel_y_g: number | null;
          accel_z_g: number | null;
          alerta_dispositivo: boolean | null;
          boot_id: string | null;
          dht22_ok: boolean | null;
          ds18b20_ok: boolean | null;
          mpu6050_ok: boolean | null;
          perfil: string | null;
          pressao_adc: number | null;
          pressao_entrada_v: number | null;
          pressao_gpio_v: number | null;
          pressao_unidade: string | null;
          sequencia: number | null;
          uptime_ms: number | null;
          altitude_m: number | null;
          bateria_v: number | null;
          bruto: Json;
          carga_motor_pct: number | null;
          classificacao_dispositivo: string | null;
          codigo_falha_can: string | null;
          device_id: string;
          equipamento_id: string;
          faixa: string | null;
          firmware: string | null;
          fix_valido: boolean;
          hdop: number | null;
          horas_motor: number | null;
          id: string;
          inclinacao_graus: number | null;
          lat: number | null;
          lon: number | null;
          medido_em: string | null;
          nivel_combustivel_pct: number | null;
          pico_impacto_g: number | null;
          posicao_fallback: boolean;
          pressao_bar: number | null;
          recebido_em: string;
          rpm_motor: number | null;
          rssi_wifi: number | null;
          rumo: number | null;
          satelites: number | null;
          score: number | null;
          score_ambiental: number | null;
          score_dispositivo: number | null;
          score_mecanico: number | null;
          temperatura_ambiente_c: number | null;
          temperatura_motor_c: number | null;
          umidade_ar_pct: number | null;
          velocidade_kmh: number | null;
          vibracao_g: number | null;
        };
        Insert: {
          accel_x_g?: number | null;
          accel_y_g?: number | null;
          accel_z_g?: number | null;
          alerta_dispositivo?: boolean | null;
          boot_id?: string | null;
          dht22_ok?: boolean | null;
          ds18b20_ok?: boolean | null;
          mpu6050_ok?: boolean | null;
          perfil?: string | null;
          pressao_adc?: number | null;
          pressao_entrada_v?: number | null;
          pressao_gpio_v?: number | null;
          pressao_unidade?: string | null;
          sequencia?: number | null;
          uptime_ms?: number | null;
          altitude_m?: number | null;
          bateria_v?: number | null;
          bruto?: Json;
          carga_motor_pct?: number | null;
          classificacao_dispositivo?: string | null;
          codigo_falha_can?: string | null;
          device_id: string;
          equipamento_id?: string;
          faixa?: string | null;
          firmware?: string | null;
          fix_valido?: boolean;
          hdop?: number | null;
          horas_motor?: number | null;
          id?: string;
          inclinacao_graus?: number | null;
          lat?: number | null;
          lon?: number | null;
          medido_em?: string | null;
          nivel_combustivel_pct?: number | null;
          pico_impacto_g?: number | null;
          posicao_fallback?: boolean;
          pressao_bar?: number | null;
          recebido_em?: string;
          rpm_motor?: number | null;
          rssi_wifi?: number | null;
          rumo?: number | null;
          satelites?: number | null;
          score?: number | null;
          score_ambiental?: number | null;
          score_dispositivo?: number | null;
          score_mecanico?: number | null;
          temperatura_ambiente_c?: number | null;
          temperatura_motor_c?: number | null;
          umidade_ar_pct?: number | null;
          velocidade_kmh?: number | null;
          vibracao_g?: number | null;
        };
        Update: {
          accel_x_g?: number | null;
          accel_y_g?: number | null;
          accel_z_g?: number | null;
          alerta_dispositivo?: boolean | null;
          boot_id?: string | null;
          dht22_ok?: boolean | null;
          ds18b20_ok?: boolean | null;
          mpu6050_ok?: boolean | null;
          perfil?: string | null;
          pressao_adc?: number | null;
          pressao_entrada_v?: number | null;
          pressao_gpio_v?: number | null;
          pressao_unidade?: string | null;
          sequencia?: number | null;
          uptime_ms?: number | null;
          altitude_m?: number | null;
          bateria_v?: number | null;
          bruto?: Json;
          carga_motor_pct?: number | null;
          classificacao_dispositivo?: string | null;
          codigo_falha_can?: string | null;
          device_id?: string;
          equipamento_id?: string;
          faixa?: string | null;
          firmware?: string | null;
          fix_valido?: boolean;
          hdop?: number | null;
          horas_motor?: number | null;
          id?: string;
          inclinacao_graus?: number | null;
          lat?: number | null;
          lon?: number | null;
          medido_em?: string | null;
          nivel_combustivel_pct?: number | null;
          pico_impacto_g?: number | null;
          posicao_fallback?: boolean;
          pressao_bar?: number | null;
          recebido_em?: string;
          rpm_motor?: number | null;
          rssi_wifi?: number | null;
          rumo?: number | null;
          satelites?: number | null;
          score?: number | null;
          score_ambiental?: number | null;
          score_dispositivo?: number | null;
          score_mecanico?: number | null;
          temperatura_ambiente_c?: number | null;
          temperatura_motor_c?: number | null;
          umidade_ar_pct?: number | null;
          velocidade_kmh?: number | null;
          vibracao_g?: number | null;
        };
        Relationships: [];
      };
      geofences: {
        Row: {
          ativo: boolean;
          created_at: string;
          criado_por: string | null;
          fazenda_id: string;
          fonte: string;
          id: string;
          nome: string;
          pontos: Json;
          tipo: string;
          updated_at: string;
        };
        Insert: {
          ativo?: boolean;
          created_at?: string;
          criado_por?: string | null;
          fazenda_id: string;
          fonte?: string;
          id?: string;
          nome?: string;
          pontos?: Json;
          tipo?: string;
          updated_at?: string;
        };
        Update: {
          ativo?: boolean;
          created_at?: string;
          criado_por?: string | null;
          fazenda_id?: string;
          fonte?: string;
          id?: string;
          nome?: string;
          pontos?: Json;
          tipo?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      papeis_usuario: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      perfis_usuario: {
        Row: {
          ativo: boolean;
          created_at: string;
          email: string;
          fazendas_permitidas: string[];
          id: string;
          nome: string;
          perfil: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          ativo?: boolean;
          created_at?: string;
          email: string;
          fazendas_permitidas?: string[];
          id?: string;
          nome?: string;
          perfil?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          ativo?: boolean;
          created_at?: string;
          email?: string;
          fazendas_permitidas?: string[];
          id?: string;
          nome?: string;
          perfil?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      politicas_risco: {
        Row: {
          atualizado_por: string | null;
          chave: string;
          id: string;
          updated_at: string;
          valor: Json;
        };
        Insert: {
          atualizado_por?: string | null;
          chave?: string;
          id?: string;
          updated_at?: string;
          valor?: Json;
        };
        Update: {
          atualizado_por?: string | null;
          chave?: string;
          id?: string;
          updated_at?: string;
          valor?: Json;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_admin: { Args: { _user_id: string }; Returns: boolean };
    };
    Enums: {
      app_role: "superadmin" | "admin" | "gestor" | "analista" | "tecnico" | "condutor";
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
      app_role: ["superadmin", "admin", "gestor", "analista", "tecnico", "condutor"],
    },
  },
} as const;
