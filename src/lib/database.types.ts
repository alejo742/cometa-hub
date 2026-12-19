
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "therapists": {
                  Row: {
                    "active": boolean,"booking_url": string,"created_at": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"booking_url": string,"created_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "active"?: boolean,"booking_url"?: string,"created_at"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: []
                },
            "therapist_assignments": {
                  Row: {
                    "assigned_at": string,"person_id": string,"therapist_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_at"?: string,"person_id": string,"therapist_id": string
                  }
                  Update: {
                    "assigned_at"?: string,"person_id"?: string,"therapist_id"?: string
                  }
                  Relationships: []
                },
            "app_config": {
                  Row: {
                    "key": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"value": NonNullable<Json>
                  }
                  Update: {
                    "key"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"assignment_transitions": {
                  Row: {
                    "actor_id": string | null,"assignment_id": string,"at": string,"from_state": Database["public"]['Enums']["assignment_state"],"id": number,"note": string | null,"to_state": Database["public"]['Enums']["assignment_state"]
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"assignment_id": string,"at"?: string,"from_state": Database["public"]['Enums']["assignment_state"],"id"?: never,"note"?: string | null,"to_state": Database["public"]['Enums']["assignment_state"]
                  }
                  Update: {
                    "actor_id"?: string | null,"assignment_id"?: string,"at"?: string,"from_state"?: Database["public"]['Enums']["assignment_state"],"id"?: never,"note"?: string | null,"to_state"?: Database["public"]['Enums']["assignment_state"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "assignment_transitions_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignment_transitions_assignment_id_fkey"
      columns: ["assignment_id"]
isOneToOne: false
      referencedRelation: "request_assignments"
      referencedColumns: ["id"]
    }
                  ]
                },"awards": {
                  Row: {
                    "amount_minor": number,"approval_note": string,"benefit_id": string,"currency": string,"funding_source": string,"id": string,"period_label": string,"person_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"approval_note"?: string,"benefit_id": string,"currency": string,"funding_source"?: string,"id"?: string,"period_label": string,"person_id": string
                  }
                  Update: {
                    "amount_minor"?: number,"approval_note"?: string,"benefit_id"?: string,"currency"?: string,"funding_source"?: string,"id"?: string,"period_label"?: string,"person_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "awards_benefit_id_fkey"
      columns: ["benefit_id"]
isOneToOne: false
      referencedRelation: "benefit_definitions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "awards_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"benefit_definitions": {
                  Row: {
                    "code": string,"created_at": string,"created_by": string | null,"evidence": NonNullable<Json>,"fields": NonNullable<Json>,"funding_mode": string,"id": string,"label": string,"period": string,"policy_resource_id": string | null,"purpose": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"created_by"?: string | null,"evidence"?: NonNullable<Json>,"fields"?: NonNullable<Json>,"funding_mode": string,"id"?: string,"label": string,"period": string,"policy_resource_id"?: string | null,"purpose"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"created_by"?: string | null,"evidence"?: NonNullable<Json>,"fields"?: NonNullable<Json>,"funding_mode"?: string,"id"?: string,"label"?: string,"period"?: string,"policy_resource_id"?: string | null,"purpose"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "benefit_definitions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "benefit_definitions_policy_resource_id_fkey"
      columns: ["policy_resource_id"]
isOneToOne: false
      referencedRelation: "resources"
      referencedColumns: ["id"]
    }
                  ]
                },"coverage_notes": {
                  Row: {
                    "benefit_id": string,"effective_from": string,"id": string,"person_id": string,"reason": string
                  }
                  ComputedFields: never
                  Insert: {
                    "benefit_id": string,"effective_from": string,"id"?: string,"person_id": string,"reason": string
                  }
                  Update: {
                    "benefit_id"?: string,"effective_from"?: string,"id"?: string,"person_id"?: string,"reason"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coverage_notes_benefit_id_fkey"
      columns: ["benefit_id"]
isOneToOne: false
      referencedRelation: "benefit_definitions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coverage_notes_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"disbursements": {
                  Row: {
                    "amount_minor": number,"award_id": string,"currency": string,"date": string,"id": string,"note": string,"state": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"award_id": string,"currency": string,"date": string,"id"?: string,"note"?: string,"state": string
                  }
                  Update: {
                    "amount_minor"?: number,"award_id"?: string,"currency"?: string,"date"?: string,"id"?: string,"note"?: string,"state"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "disbursements_award_id_fkey"
      columns: ["award_id"]
isOneToOne: false
      referencedRelation: "awards"
      referencedColumns: ["id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "basis": string,"cohort": string,"id": string,"person_id": string,"program": string,"starts_on": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "basis": string,"cohort": string,"id"?: string,"person_id": string,"program"?: string,"starts_on": string,"status": string
                  }
                  Update: {
                    "basis"?: string,"cohort"?: string,"id"?: string,"person_id"?: string,"program"?: string,"starts_on"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"pending_links": {
                  Row: {
                    "created_at": string,"email": string,"grant_staff": boolean,"person_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"grant_staff"?: boolean,"person_id": string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"grant_staff"?: boolean,"person_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pending_links_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"people": {
                  Row: {
                    "auth_user_id": string | null,"avatar_color": string,"created_at": string,"current_city": string,"full_name": string,"graduation_year": number | null,"id": string,"lifecycle": string,"locale": string,"preferred_name": string,"pronouns": string | null,"time_zone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth_user_id"?: string | null,"avatar_color"?: string,"created_at"?: string,"current_city"?: string,"full_name": string,"graduation_year"?: number | null,"id"?: string,"lifecycle": string,"locale"?: string,"preferred_name": string,"pronouns"?: string | null,"time_zone"?: string
                  }
                  Update: {
                    "auth_user_id"?: string | null,"avatar_color"?: string,"created_at"?: string,"current_city"?: string,"full_name"?: string,"graduation_year"?: number | null,"id"?: string,"lifecycle"?: string,"locale"?: string,"preferred_name"?: string,"pronouns"?: string | null,"time_zone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profile_snapshots": {
                  Row: {
                    "assignment_id": string,"confirmed_at": string,"content": NonNullable<Json>,"id": string,"period_label": string,"person_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignment_id": string,"confirmed_at"?: string,"content": NonNullable<Json>,"id"?: string,"period_label": string,"person_id": string
                  }
                  Update: {
                    "assignment_id"?: string,"confirmed_at"?: string,"content"?: NonNullable<Json>,"id"?: string,"period_label"?: string,"person_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_snapshots_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "bio": string,"education": NonNullable<Json>,"experiences": NonNullable<Json>,"peer_visible": NonNullable<Json>,"person_id": string,"topics": (string)[],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bio"?: string,"education"?: NonNullable<Json>,"experiences"?: NonNullable<Json>,"peer_visible"?: NonNullable<Json>,"person_id": string,"topics"?: (string)[],"updated_at"?: string
                  }
                  Update: {
                    "bio"?: string,"education"?: NonNullable<Json>,"experiences"?: NonNullable<Json>,"peer_visible"?: NonNullable<Json>,"person_id"?: string,"topics"?: (string)[],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_person_id_fkey"
      columns: ["person_id"]
isOneToOne: true
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"request_assignments": {
                  Row: {
                    "basis": string | null,"due_at": string,"id": string,"person_id": string,"request_id": string,"state": Database["public"]['Enums']["assignment_state"],"time_zone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "basis"?: string | null,"due_at": string,"id"?: string,"person_id": string,"request_id": string,"state"?: Database["public"]['Enums']["assignment_state"],"time_zone": string
                  }
                  Update: {
                    "basis"?: string | null,"due_at"?: string,"id"?: string,"person_id"?: string,"request_id"?: string,"state"?: Database["public"]['Enums']["assignment_state"],"time_zone"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "request_assignments_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "request_assignments_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "request_definitions"
      referencedColumns: ["id"]
    }
                  ]
                },"request_definitions": {
                  Row: {
                    "allow_not_applicable": boolean,"attendance_required": boolean,"audience_note": string,"benefit_id": string | null,"capacity_seats": number | null,"capacity_taken": number | null,"completion_rule": string,"default_due_at": string,"description": string,"external_url": string | null,"id": string,"kind": string,"opens_at": string,"owner": string,"resource_ids": (string)[],"response_required": boolean,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_not_applicable"?: boolean,"attendance_required"?: boolean,"audience_note"?: string,"benefit_id"?: string | null,"capacity_seats"?: number | null,"capacity_taken"?: number | null,"completion_rule": string,"default_due_at": string,"description"?: string,"external_url"?: string | null,"id"?: string,"kind": string,"opens_at"?: string,"owner"?: string,"resource_ids"?: (string)[],"response_required"?: boolean,"title": string
                  }
                  Update: {
                    "allow_not_applicable"?: boolean,"attendance_required"?: boolean,"audience_note"?: string,"benefit_id"?: string | null,"capacity_seats"?: number | null,"capacity_taken"?: number | null,"completion_rule"?: string,"default_due_at"?: string,"description"?: string,"external_url"?: string | null,"id"?: string,"kind"?: string,"opens_at"?: string,"owner"?: string,"resource_ids"?: (string)[],"response_required"?: boolean,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "request_definitions_benefit_id_fkey"
      columns: ["benefit_id"]
isOneToOne: false
      referencedRelation: "benefit_definitions"
      referencedColumns: ["id"]
    }
                  ]
                },"resource_drafts": {
                  Row: {
                    "audiences": (string)[],"based_on_version": number | null,"body": string,"change_note": string,"external_url": string | null,"owner": string,"resource_id": string,"review_by": string | null,"summary": string,"title": string,"topics": (string)[],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "audiences"?: (string)[],"based_on_version"?: number | null,"body"?: string,"change_note"?: string,"external_url"?: string | null,"owner"?: string,"resource_id": string,"review_by"?: string | null,"summary"?: string,"title": string,"topics"?: (string)[],"updated_at"?: string
                  }
                  Update: {
                    "audiences"?: (string)[],"based_on_version"?: number | null,"body"?: string,"change_note"?: string,"external_url"?: string | null,"owner"?: string,"resource_id"?: string,"review_by"?: string | null,"summary"?: string,"title"?: string,"topics"?: (string)[],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "resource_drafts_resource_id_fkey"
      columns: ["resource_id"]
isOneToOne: true
      referencedRelation: "resources"
      referencedColumns: ["id"]
    }
                  ]
                },"resource_versions": {
                  Row: {
                    "audiences": (string)[],"body": string,"change_note": string,"external_url": string | null,"owner": string,"published_at": string,"resource_id": string,"review_by": string,"summary": string,"title": string,"topics": (string)[],"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "audiences": (string)[],"body"?: string,"change_note": string,"external_url"?: string | null,"owner": string,"published_at"?: string,"resource_id": string,"review_by": string,"summary"?: string,"title": string,"topics"?: (string)[],"version": number
                  }
                  Update: {
                    "audiences"?: (string)[],"body"?: string,"change_note"?: string,"external_url"?: string | null,"owner"?: string,"published_at"?: string,"resource_id"?: string,"review_by"?: string,"summary"?: string,"title"?: string,"topics"?: (string)[],"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "resource_versions_resource_id_fkey"
      columns: ["resource_id"]
isOneToOne: false
      referencedRelation: "resources"
      referencedColumns: ["id"]
    }
                  ]
                },"resources": {
                  Row: {
                    "archived": boolean,"created_at": string,"id": string,"kind": string,"restricted": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "archived"?: boolean,"created_at"?: string,"id"?: string,"kind"?: string,"restricted"?: boolean
                  }
                  Update: {
                    "archived"?: boolean,"created_at"?: string,"id"?: string,"kind"?: string,"restricted"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"review_decisions": {
                  Row: {
                    "at": string,"decision": string,"field_notes": NonNullable<Json>,"id": string,"message": string,"reviewer_id": string,"revision_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"decision": string,"field_notes"?: NonNullable<Json>,"id"?: string,"message"?: string,"reviewer_id": string,"revision_id": string
                  }
                  Update: {
                    "at"?: string,"decision"?: string,"field_notes"?: NonNullable<Json>,"id"?: string,"message"?: string,"reviewer_id"?: string,"revision_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "review_decisions_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "review_decisions_revision_id_fkey"
      columns: ["revision_id"]
isOneToOne: false
      referencedRelation: "submission_revisions"
      referencedColumns: ["id"]
    }
                  ]
                },"role_assignments": {
                  Row: {
                    "person_id": string,"role": string
                  }
                  ComputedFields: never
                  Insert: {
                    "person_id": string,"role": string
                  }
                  Update: {
                    "person_id"?: string,"role"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_assignments_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"submission_revisions": {
                  Row: {
                    "evidence": NonNullable<Json>,"id": string,"idempotency_key": string,"number": number,"policy_versions": NonNullable<Json>,"reference": string,"response": string | null,"submission_id": string,"submitted_at": string,"values": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "evidence"?: NonNullable<Json>,"id"?: string,"idempotency_key": string,"number": number,"policy_versions"?: NonNullable<Json>,"reference": string,"response"?: string | null,"submission_id": string,"submitted_at"?: string,"values"?: NonNullable<Json>
                  }
                  Update: {
                    "evidence"?: NonNullable<Json>,"id"?: string,"idempotency_key"?: string,"number"?: number,"policy_versions"?: NonNullable<Json>,"reference"?: string,"response"?: string | null,"submission_id"?: string,"submitted_at"?: string,"values"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "submission_revisions_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: false
      referencedRelation: "submissions"
      referencedColumns: ["id"]
    }
                  ]
                },"submissions": {
                  Row: {
                    "assignment_id": string,"draft": Json | null,"draft_saved_at": string | null,"id": string,"owner_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignment_id": string,"draft"?: Json | null,"draft_saved_at"?: string | null,"id"?: string,"owner_id": string
                  }
                  Update: {
                    "assignment_id"?: string,"draft"?: Json | null,"draft_saved_at"?: string | null,"id"?: string,"owner_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "submissions_assignment_id_fkey"
      columns: ["assignment_id"]
isOneToOne: true
      referencedRelation: "request_assignments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "submissions_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "admin_link_user":
{ Args: { "p_email": string,"p_person_id": string,"p_staff"?: boolean }; Returns: string
                           },
"apply_transition":
{ Args: { "p_actor": string,"p_assignment_id": string,"p_note": string,"p_to": Database["public"]['Enums']["assignment_state"] }; Returns: undefined
                           },
"assert_evidence_paths":
{ Args: { "p_evidence": Json,"p_person": string }; Returns: undefined
                           },
"config_flag":
{ Args: { "p_key": string }; Returns: boolean
                           },
"confirm_profile_snapshot":
{ Args: { "p_assignment_id": string,"p_idempotency_key": string,"p_period_label": string }; Returns: Json
                           },
"create_request":
{ Args: { "p_assignees": (string)[],"p_def": Json }; Returns: string
                           },
"current_person_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"is_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_wellbeing":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"mark_not_applicable":
{ Args: { "p_assignment_id": string,"p_basis": string }; Returns: undefined
                           },
"next_assignment_state":
{ Args: { "p_event": string,"p_from": Database["public"]['Enums']["assignment_state"] }; Returns: Database["public"]['Enums']["assignment_state"]
                           },
"publish_resource":
{ Args: { "p_resource_id": string }; Returns: number
                           },
"review_submission":
{ Args: { "p_assignment_id": string,"p_decision": string,"p_field_notes": Json,"p_message": string }; Returns: undefined
                           },
"save_draft":
{ Args: { "p_assignment_id": string,"p_evidence": Json,"p_values": Json }; Returns: undefined
                           },
"staff_transition":
{ Args: { "p_assignment_id": string,"p_event": string,"p_note": string }; Returns: undefined
                           },
"submit_revision":
{ Args: { "p_assignment_id": string,"p_evidence": Json,"p_idempotency_key": string,"p_response"?: string,"p_values": Json }; Returns: Json
                           },
"validate_submission":
{ Args: { "p_def": Omit<Database["public"]['Tables']["request_definitions"]['Row'], Database["public"]['Tables']["request_definitions"]['ComputedFields']>,"p_evidence": Json,"p_response": string,"p_values": Json }; Returns: undefined
                           }
          }
          Enums: {
            "assignment_state": "assigned"|"in_progress"|"submitted"|"in_review"|"changes_requested"|"resubmitted"|"completed"|"not_applicable"|"waived"|"cancelled"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "assignment_state": ["assigned", "in_progress", "submitted", "in_review", "changes_requested", "resubmitted", "completed", "not_applicable", "waived", "cancelled"]
          }
        }
} as const
