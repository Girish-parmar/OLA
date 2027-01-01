
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"after": Json | null,"before": Json | null,"created_at": string,"entity": string,"entity_id": string | null,"id": string,"ip": unknown,"request_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"entity": string,"entity_id"?: string | null,"id"?: string,"ip"?: unknown,"request_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"entity"?: string,"entity_id"?: string | null,"id"?: string,"ip"?: unknown,"request_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"bookmarks": {
                  Row: {
                    "at_s": number,"created_at": string,"id": string,"lesson_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at_s": number,"created_at"?: string,"id"?: string,"lesson_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "at_s"?: number,"created_at"?: string,"id"?: string,"lesson_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bookmarks_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "lessons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookmarks_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"broken_links": {
                  Row: {
                    "count": number,"created_at": string,"id": string,"last_seen_at": string,"path": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "count"?: number,"created_at"?: string,"id"?: string,"last_seen_at"?: string,"path": string,"updated_at"?: string
                  }
                  Update: {
                    "count"?: number,"created_at"?: string,"id"?: string,"last_seen_at"?: string,"path"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"categories": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"id": string,"name": string,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"name": string,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"name"?: string,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"certificates": {
                  Row: {
                    "course_id": string,"course_snapshot": string,"created_at": string,"enrollment_id": string,"id": string,"issued_at": string,"name_snapshot": string,"public_id": string,"refunded": boolean,"revoke_reason": string | null,"revoked_at": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"course_snapshot": string,"created_at"?: string,"enrollment_id": string,"id"?: string,"issued_at"?: string,"name_snapshot": string,"public_id": string,"refunded"?: boolean,"revoke_reason"?: string | null,"revoked_at"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "course_id"?: string,"course_snapshot"?: string,"created_at"?: string,"enrollment_id"?: string,"id"?: string,"issued_at"?: string,"name_snapshot"?: string,"public_id"?: string,"refunded"?: boolean,"revoke_reason"?: string | null,"revoked_at"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "certificates_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_enrollment_id_fkey"
      columns: ["enrollment_id"]
isOneToOne: true
      referencedRelation: "enrollments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"consents": {
                  Row: {
                    "created_at": string,"granted_at": string,"granted_ip": unknown,"id": string,"purpose": Database["public"]['Enums']["consent_purpose"],"updated_at": string,"user_id": string,"withdrawn_at": string | null,"withdrawn_ip": unknown
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"granted_at"?: string,"granted_ip"?: unknown,"id"?: string,"purpose": Database["public"]['Enums']["consent_purpose"],"updated_at"?: string,"user_id": string,"withdrawn_at"?: string | null,"withdrawn_ip"?: unknown
                  }
                  Update: {
                    "created_at"?: string,"granted_at"?: string,"granted_ip"?: unknown,"id"?: string,"purpose"?: Database["public"]['Enums']["consent_purpose"],"updated_at"?: string,"user_id"?: string,"withdrawn_at"?: string | null,"withdrawn_ip"?: unknown
                  }
                  Relationships: [
                    {
      foreignKeyName: "consents_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"content_checks": {
                  Row: {
                    "created_at": string,"id": string,"result": Database["public"]['Enums']["content_result"],"reviewer_id": string | null,"rule": Database["public"]['Enums']["content_rule"],"updated_at": string,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"result"?: Database["public"]['Enums']["content_result"],"reviewer_id"?: string | null,"rule": Database["public"]['Enums']["content_rule"],"updated_at"?: string,"version_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"result"?: Database["public"]['Enums']["content_result"],"reviewer_id"?: string | null,"rule"?: Database["public"]['Enums']["content_rule"],"updated_at"?: string,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "content_checks_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "content_checks_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "course_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"course_reviews_admin": {
                  Row: {
                    "checklist": NonNullable<Json>,"comments": NonNullable<Json>,"created_at": string,"decision": Database["public"]['Enums']["course_version_status"],"id": string,"reviewer_id": string,"updated_at": string,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checklist": NonNullable<Json>,"comments"?: NonNullable<Json>,"created_at"?: string,"decision": Database["public"]['Enums']["course_version_status"],"id"?: string,"reviewer_id": string,"updated_at"?: string,"version_id": string
                  }
                  Update: {
                    "checklist"?: NonNullable<Json>,"comments"?: NonNullable<Json>,"created_at"?: string,"decision"?: Database["public"]['Enums']["course_version_status"],"id"?: string,"reviewer_id"?: string,"updated_at"?: string,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "course_reviews_admin_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "course_reviews_admin_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "course_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"course_versions": {
                  Row: {
                    "copyright_declared_at": string | null,"course_id": string,"created_at": string,"description": string | null,"id": string,"language": string,"level": Database["public"]['Enums']["course_level"],"outcomes": (string)[],"prerequisites": (string)[],"price_data_until": string | null,"price_paise": number,"status": Database["public"]['Enums']["course_version_status"],"subtitle": string | null,"thumbnail_key": string | null,"title": string,"updated_at": string,"uses_ai": boolean | null,"validity_days": number | null,"version_no": number
                  }
                  ComputedFields: never
                  Insert: {
                    "copyright_declared_at"?: string | null,"course_id": string,"created_at"?: string,"description"?: string | null,"id"?: string,"language"?: string,"level"?: Database["public"]['Enums']["course_level"],"outcomes"?: (string)[],"prerequisites"?: (string)[],"price_data_until"?: string | null,"price_paise"?: number,"status"?: Database["public"]['Enums']["course_version_status"],"subtitle"?: string | null,"thumbnail_key"?: string | null,"title": string,"updated_at"?: string,"uses_ai"?: boolean | null,"validity_days"?: number | null,"version_no": number
                  }
                  Update: {
                    "copyright_declared_at"?: string | null,"course_id"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"language"?: string,"level"?: Database["public"]['Enums']["course_level"],"outcomes"?: (string)[],"prerequisites"?: (string)[],"price_data_until"?: string | null,"price_paise"?: number,"status"?: Database["public"]['Enums']["course_version_status"],"subtitle"?: string | null,"thumbnail_key"?: string | null,"title"?: string,"updated_at"?: string,"uses_ai"?: boolean | null,"validity_days"?: number | null,"version_no"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "course_versions_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    }
                  ]
                },"courses": {
                  Row: {
                    "category_id": string | null,"created_at": string,"creator_id": string,"deleted_at": string | null,"id": string,"is_featured": boolean,"published_version_id": string | null,"rating_avg": number | null,"regulated_topic": Database["public"]['Enums']["regulated_topic"] | null,"slug": string,"status": Database["public"]['Enums']["course_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id"?: string | null,"created_at"?: string,"creator_id": string,"deleted_at"?: string | null,"id"?: string,"is_featured"?: boolean,"published_version_id"?: string | null,"rating_avg"?: number | null,"regulated_topic"?: Database["public"]['Enums']["regulated_topic"] | null,"slug": string,"status"?: Database["public"]['Enums']["course_status"],"updated_at"?: string
                  }
                  Update: {
                    "category_id"?: string | null,"created_at"?: string,"creator_id"?: string,"deleted_at"?: string | null,"id"?: string,"is_featured"?: boolean,"published_version_id"?: string | null,"rating_avg"?: number | null,"regulated_topic"?: Database["public"]['Enums']["regulated_topic"] | null,"slug"?: string,"status"?: Database["public"]['Enums']["course_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "courses_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "courses_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "courses_published_version_fk"
      columns: ["published_version_id","id"]
isOneToOne: false
      referencedRelation: "course_versions"
      referencedColumns: ["id","course_id"]
    }
                  ]
                },"credit_notes": {
                  Row: {
                    "cgst_paise": number,"created_at": string,"id": string,"igst_paise": number,"invoice_id": string,"number": string,"refund_id": string,"sgst_paise": number,"taxable_paise": number,"title": string,"total_paise": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cgst_paise"?: number,"created_at"?: string,"id"?: string,"igst_paise"?: number,"invoice_id": string,"number": string,"refund_id": string,"sgst_paise"?: number,"taxable_paise": number,"title": string,"total_paise": number,"updated_at"?: string
                  }
                  Update: {
                    "cgst_paise"?: number,"created_at"?: string,"id"?: string,"igst_paise"?: number,"invoice_id"?: string,"number"?: string,"refund_id"?: string,"sgst_paise"?: number,"taxable_paise"?: number,"title"?: string,"total_paise"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "credit_notes_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_notes_refund_id_fkey"
      columns: ["refund_id"]
isOneToOne: true
      referencedRelation: "refunds"
      referencedColumns: ["id"]
    }
                  ]
                },"data_requests": {
                  Row: {
                    "created_at": string,"details": string | null,"due_at": string,"id": string,"kind": Database["public"]['Enums']["data_request_kind"],"overdue_alerted_at": string | null,"status": Database["public"]['Enums']["data_request_status"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"details"?: string | null,"due_at": string,"id"?: string,"kind": Database["public"]['Enums']["data_request_kind"],"overdue_alerted_at"?: string | null,"status"?: Database["public"]['Enums']["data_request_status"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"details"?: string | null,"due_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["data_request_kind"],"overdue_alerted_at"?: string | null,"status"?: Database["public"]['Enums']["data_request_status"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "data_requests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"devices": {
                  Row: {
                    "created_at": string,"id": string,"label": string,"last_seen_at": string,"revoked_at": string | null,"session_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"label": string,"last_seen_at"?: string,"revoked_at"?: string | null,"session_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"label"?: string,"last_seen_at"?: string,"revoked_at"?: string | null,"session_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"enrollments": {
                  Row: {
                    "course_id": string,"created_at": string,"expires_at": string | null,"id": string,"source_order_item_id": string,"status": Database["public"]['Enums']["enrollment_status"],"updated_at": string,"user_id": string,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"created_at"?: string,"expires_at"?: string | null,"id"?: string,"source_order_item_id": string,"status"?: Database["public"]['Enums']["enrollment_status"],"updated_at"?: string,"user_id": string,"version_id": string
                  }
                  Update: {
                    "course_id"?: string,"created_at"?: string,"expires_at"?: string | null,"id"?: string,"source_order_item_id"?: string,"status"?: Database["public"]['Enums']["enrollment_status"],"updated_at"?: string,"user_id"?: string,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "enrollments_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enrollments_source_order_item_id_fkey"
      columns: ["source_order_item_id"]
isOneToOne: true
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enrollments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "enrollments_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "course_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"feature_flags": {
                  Row: {
                    "created_at": string,"enabled": boolean,"id": string,"key": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"enabled"?: boolean,"id"?: string,"key": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"enabled"?: boolean,"id"?: string,"key"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"idempotency_keys": {
                  Row: {
                    "action": string,"created_at": string,"id": string,"key": string,"request_hash": string,"response": Json | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"created_at"?: string,"id"?: string,"key": string,"request_hash": string,"response"?: Json | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "action"?: string,"created_at"?: string,"id"?: string,"key"?: string,"request_hash"?: string,"response"?: Json | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "idempotency_keys_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"incidents": {
                  Row: {
                    "checklist": NonNullable<Json>,"created_at": string,"created_by": string,"details": string,"detected_at": string,"id": string,"overdue_alerted_at": string | null,"report_due_at": string,"severity": Database["public"]['Enums']["incident_severity"],"status": Database["public"]['Enums']["incident_status"],"timeline": NonNullable<Json>,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checklist": NonNullable<Json>,"created_at"?: string,"created_by": string,"details": string,"detected_at": string,"id"?: string,"overdue_alerted_at"?: string | null,"report_due_at": string,"severity": Database["public"]['Enums']["incident_severity"],"status"?: Database["public"]['Enums']["incident_status"],"timeline"?: NonNullable<Json>,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "checklist"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string,"details"?: string,"detected_at"?: string,"id"?: string,"overdue_alerted_at"?: string | null,"report_due_at"?: string,"severity"?: Database["public"]['Enums']["incident_severity"],"status"?: Database["public"]['Enums']["incident_status"],"timeline"?: NonNullable<Json>,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "incidents_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"invoices": {
                  Row: {
                    "buyer": NonNullable<Json>,"cgst_paise": number,"created_at": string,"id": string,"igst_paise": number,"lines": NonNullable<Json>,"number": string,"order_id": string,"seller": NonNullable<Json>,"sgst_paise": number,"tax_rate_bps": number,"taxable_paise": number,"total_paise": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "buyer": NonNullable<Json>,"cgst_paise"?: number,"created_at"?: string,"id"?: string,"igst_paise"?: number,"lines": NonNullable<Json>,"number": string,"order_id": string,"seller": NonNullable<Json>,"sgst_paise"?: number,"tax_rate_bps": number,"taxable_paise": number,"total_paise": number,"updated_at"?: string
                  }
                  Update: {
                    "buyer"?: NonNullable<Json>,"cgst_paise"?: number,"created_at"?: string,"id"?: string,"igst_paise"?: number,"lines"?: NonNullable<Json>,"number"?: string,"order_id"?: string,"seller"?: NonNullable<Json>,"sgst_paise"?: number,"tax_rate_bps"?: number,"taxable_paise"?: number,"total_paise"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoices_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"jobs": {
                  Row: {
                    "attempts": number,"created_at": string,"id": string,"kind": string,"payload": NonNullable<Json>,"run_at": string,"status": Database["public"]['Enums']["job_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"id"?: string,"kind": string,"payload"?: NonNullable<Json>,"run_at"?: string,"status"?: Database["public"]['Enums']["job_status"],"updated_at"?: string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"id"?: string,"kind"?: string,"payload"?: NonNullable<Json>,"run_at"?: string,"status"?: Database["public"]['Enums']["job_status"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ledger_accounts": {
                  Row: {
                    "code": string,"created_at": string,"id": string,"kind": Database["public"]['Enums']["ledger_kind"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"id"?: string,"kind": Database["public"]['Enums']["ledger_kind"],"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["ledger_kind"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ledger_entries": {
                  Row: {
                    "account_id": string,"created_at": string,"credit_paise": number,"debit_paise": number,"id": string,"transaction_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"created_at"?: string,"credit_paise"?: number,"debit_paise"?: number,"id"?: string,"transaction_id": string,"updated_at"?: string
                  }
                  Update: {
                    "account_id"?: string,"created_at"?: string,"credit_paise"?: number,"debit_paise"?: number,"id"?: string,"transaction_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ledger_entries_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "ledger_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ledger_entries_transaction_id_fkey"
      columns: ["transaction_id"]
isOneToOne: false
      referencedRelation: "ledger_transactions"
      referencedColumns: ["id"]
    }
                  ]
                },"ledger_transactions": {
                  Row: {
                    "created_at": string,"id": string,"ref_id": string,"ref_type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"ref_id": string,"ref_type": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"ref_id"?: string,"ref_type"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"lesson_assets": {
                  Row: {
                    "created_at": string,"id": string,"kind": Database["public"]['Enums']["asset_kind"],"lesson_id": string,"scan_status": Database["public"]['Enums']["scan_status"],"storage_key": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind": Database["public"]['Enums']["asset_kind"],"lesson_id": string,"scan_status"?: Database["public"]['Enums']["scan_status"],"storage_key": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["asset_kind"],"lesson_id"?: string,"scan_status"?: Database["public"]['Enums']["scan_status"],"storage_key"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lesson_assets_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "lessons"
      referencedColumns: ["id"]
    }
                  ]
                },"lesson_contents": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"lesson_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"id"?: string,"lesson_id": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"lesson_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lesson_contents_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: true
      referencedRelation: "lessons"
      referencedColumns: ["id"]
    }
                  ]
                },"lesson_progress": {
                  Row: {
                    "completed_at": string | null,"created_at": string,"credit_from": string,"id": string,"lesson_id": string,"position_s": number,"updated_at": string,"user_id": string,"watched": unknown,"watched_pct": number
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"created_at"?: string,"credit_from": string,"id"?: string,"lesson_id": string,"position_s"?: number,"updated_at"?: string,"user_id": string,"watched"?: unknown,"watched_pct"?: number
                  }
                  Update: {
                    "completed_at"?: string | null,"created_at"?: string,"credit_from"?: string,"id"?: string,"lesson_id"?: string,"position_s"?: number,"updated_at"?: string,"user_id"?: string,"watched"?: unknown,"watched_pct"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "lesson_progress_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "lessons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lesson_progress_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"lessons": {
                  Row: {
                    "created_at": string,"id": string,"is_preview": boolean,"origin_id": string | null,"position": number,"required": boolean,"section_id": string,"title": string,"type": Database["public"]['Enums']["lesson_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_preview"?: boolean,"origin_id"?: string | null,"position": number,"required"?: boolean,"section_id": string,"title": string,"type": Database["public"]['Enums']["lesson_type"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_preview"?: boolean,"origin_id"?: string | null,"position"?: number,"required"?: boolean,"section_id"?: string,"title"?: string,"type"?: Database["public"]['Enums']["lesson_type"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lessons_origin_id_fkey"
      columns: ["origin_id"]
isOneToOne: false
      referencedRelation: "lessons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lessons_section_id_fkey"
      columns: ["section_id"]
isOneToOne: false
      referencedRelation: "sections"
      referencedColumns: ["id"]
    }
                  ]
                },"notes": {
                  Row: {
                    "at_s": number | null,"body": string,"created_at": string,"id": string,"lesson_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at_s"?: number | null,"body": string,"created_at"?: string,"id"?: string,"lesson_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "at_s"?: number | null,"body"?: string,"created_at"?: string,"id"?: string,"lesson_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notes_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "lessons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"notification_preferences": {
                  Row: {
                    "category": Database["public"]['Enums']["notification_category"],"channel": Database["public"]['Enums']["notification_channel"],"created_at": string,"enabled": boolean,"id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": Database["public"]['Enums']["notification_category"],"channel": Database["public"]['Enums']["notification_channel"],"created_at"?: string,"enabled": boolean,"id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "category"?: Database["public"]['Enums']["notification_category"],"channel"?: Database["public"]['Enums']["notification_channel"],"created_at"?: string,"enabled"?: boolean,"id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "address": string | null,"attempts": number,"body": string,"category": Database["public"]['Enums']["notification_category"],"channel": Database["public"]['Enums']["notification_channel"],"created_at": string,"dedupe_key": string,"event": string,"first_tried_at": string | null,"id": string,"is_urgent": boolean,"last_error": string | null,"path": string | null,"provider_id": string | null,"read_at": string | null,"send_at": string,"sent_at": string | null,"status": Database["public"]['Enums']["notification_status"],"title": string,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"attempts"?: number,"body": string,"category": Database["public"]['Enums']["notification_category"],"channel": Database["public"]['Enums']["notification_channel"],"created_at"?: string,"dedupe_key": string,"event": string,"first_tried_at"?: string | null,"id"?: string,"is_urgent": boolean,"last_error"?: string | null,"path"?: string | null,"provider_id"?: string | null,"read_at"?: string | null,"send_at"?: string,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["notification_status"],"title": string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"attempts"?: number,"body"?: string,"category"?: Database["public"]['Enums']["notification_category"],"channel"?: Database["public"]['Enums']["notification_channel"],"created_at"?: string,"dedupe_key"?: string,"event"?: string,"first_tried_at"?: string | null,"id"?: string,"is_urgent"?: boolean,"last_error"?: string | null,"path"?: string | null,"provider_id"?: string | null,"read_at"?: string | null,"send_at"?: string,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["notification_status"],"title"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"number_series": {
                  Row: {
                    "created_at": string,"id": string,"key": string,"last_number": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"key": string,"last_number": number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"key"?: string,"last_number"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"order_items": {
                  Row: {
                    "course_id": string,"created_at": string,"id": string,"order_id": string,"price_paise": number,"tax_paise": number,"title": string,"updated_at": string,"validity_days": number | null,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"created_at"?: string,"id"?: string,"order_id": string,"price_paise": number,"tax_paise": number,"title": string,"updated_at"?: string,"validity_days"?: number | null,"version_id": string
                  }
                  Update: {
                    "course_id"?: string,"created_at"?: string,"id"?: string,"order_id"?: string,"price_paise"?: number,"tax_paise"?: number,"title"?: string,"updated_at"?: string,"validity_days"?: number | null,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "course_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "buyer_address": string | null,"buyer_gstin": string | null,"buyer_name": string | null,"buyer_state": string | null,"checked_at": string | null,"created_at": string,"discount_paise": number,"expires_at": string,"id": string,"number": string,"paid_at": string | null,"payment_id": string | null,"provider_order_id": string | null,"seller": Json | null,"status": Database["public"]['Enums']["order_status"],"subtotal_paise": number,"tax_paise": number,"tax_rate_bps": number,"total_paise": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "buyer_address"?: string | null,"buyer_gstin"?: string | null,"buyer_name"?: string | null,"buyer_state"?: string | null,"checked_at"?: string | null,"created_at"?: string,"discount_paise"?: number,"expires_at": string,"id"?: string,"number"?: string,"paid_at"?: string | null,"payment_id"?: string | null,"provider_order_id"?: string | null,"seller"?: Json | null,"status"?: Database["public"]['Enums']["order_status"],"subtotal_paise": number,"tax_paise": number,"tax_rate_bps": number,"total_paise": number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "buyer_address"?: string | null,"buyer_gstin"?: string | null,"buyer_name"?: string | null,"buyer_state"?: string | null,"checked_at"?: string | null,"created_at"?: string,"discount_paise"?: number,"expires_at"?: string,"id"?: string,"number"?: string,"paid_at"?: string | null,"payment_id"?: string | null,"provider_order_id"?: string | null,"seller"?: Json | null,"status"?: Database["public"]['Enums']["order_status"],"subtotal_paise"?: number,"tax_paise"?: number,"tax_rate_bps"?: number,"total_paise"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"payment_events": {
                  Row: {
                    "created_at": string,"event": string,"id": string,"order_id": string | null,"outcome": string,"payload_hash": string,"provider_event_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event": string,"id"?: string,"order_id"?: string | null,"outcome": string,"payload_hash": string,"provider_event_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"event"?: string,"id"?: string,"order_id"?: string | null,"outcome"?: string,"payload_hash"?: string,"provider_event_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_events_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_paise": number,"created_at": string,"error_code": string | null,"fee_paise": number | null,"id": string,"order_id": string,"provider_id": string,"status": Database["public"]['Enums']["payment_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"created_at"?: string,"error_code"?: string | null,"fee_paise"?: number | null,"id"?: string,"order_id": string,"provider_id": string,"status": Database["public"]['Enums']["payment_status"],"updated_at"?: string
                  }
                  Update: {
                    "amount_paise"?: number,"created_at"?: string,"error_code"?: string | null,"fee_paise"?: number | null,"id"?: string,"order_id"?: string,"provider_id"?: string,"status"?: Database["public"]['Enums']["payment_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"permissions": {
                  Row: {
                    "created_at": string,"id": string,"key": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"key": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"key"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"policies": {
                  Row: {
                    "body": string,"created_at": string,"effective_at": string | null,"id": string,"is_material": boolean,"kind": Database["public"]['Enums']["policy_kind"],"published_at": string | null,"published_by": string | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"effective_at"?: string | null,"id"?: string,"is_material"?: boolean,"kind": Database["public"]['Enums']["policy_kind"],"published_at"?: string | null,"published_by"?: string | null,"updated_at"?: string,"version": number
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"effective_at"?: string | null,"id"?: string,"is_material"?: boolean,"kind"?: Database["public"]['Enums']["policy_kind"],"published_at"?: string | null,"published_by"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "policies_published_by_fkey"
      columns: ["published_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"policy_acceptances": {
                  Row: {
                    "created_at": string,"id": string,"ip": unknown,"policy_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"ip"?: unknown,"policy_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"ip"?: unknown,"policy_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "policy_acceptances_policy_id_fkey"
      columns: ["policy_id"]
isOneToOne: false
      referencedRelation: "policies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "policy_acceptances_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"creator_slug": string | null,"deleted_at": string | null,"dob": string | null,"full_name": string | null,"id": string,"is_minor": boolean | null,"locale": string,"state": Database["public"]['Enums']["user_state"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"creator_slug"?: string | null,"deleted_at"?: string | null,"dob"?: string | null,"full_name"?: string | null,"id"?: string,"is_minor"?: boolean | null,"locale"?: string,"state"?: Database["public"]['Enums']["user_state"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"creator_slug"?: string | null,"deleted_at"?: string | null,"dob"?: string | null,"full_name"?: string | null,"id"?: string,"is_minor"?: boolean | null,"locale"?: string,"state"?: Database["public"]['Enums']["user_state"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"qa_posts": {
                  Row: {
                    "body": string,"created_at": string,"from_teacher": boolean,"id": string,"status": Database["public"]['Enums']["post_status"],"thread_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"from_teacher": boolean,"id"?: string,"status"?: Database["public"]['Enums']["post_status"],"thread_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"from_teacher"?: boolean,"id"?: string,"status"?: Database["public"]['Enums']["post_status"],"thread_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "qa_posts_thread_id_fkey"
      columns: ["thread_id"]
isOneToOne: false
      referencedRelation: "qa_threads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qa_posts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"qa_threads": {
                  Row: {
                    "body": string,"course_id": string,"created_at": string,"id": string,"lesson_id": string,"status": Database["public"]['Enums']["post_status"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"course_id": string,"created_at"?: string,"id"?: string,"lesson_id": string,"status"?: Database["public"]['Enums']["post_status"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"course_id"?: string,"created_at"?: string,"id"?: string,"lesson_id"?: string,"status"?: Database["public"]['Enums']["post_status"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "qa_threads_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qa_threads_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "lessons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qa_threads_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"rate_limits": {
                  Row: {
                    "bucket": string,"count": number,"created_at": string,"id": string,"updated_at": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bucket": string,"count"?: number,"created_at"?: string,"id"?: string,"updated_at"?: string,"window_start": string
                  }
                  Update: {
                    "bucket"?: string,"count"?: number,"created_at"?: string,"id"?: string,"updated_at"?: string,"window_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"redirects": {
                  Row: {
                    "code": number,"created_at": string,"from_path": string,"id": string,"to_path": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": number,"created_at"?: string,"from_path": string,"id"?: string,"to_path": string,"updated_at"?: string
                  }
                  Update: {
                    "code"?: number,"created_at"?: string,"from_path"?: string,"id"?: string,"to_path"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"refunds": {
                  Row: {
                    "amount_paise": number,"approver_id": string | null,"attempts": number,"completed_at": string | null,"created_at": string,"decided_at": string | null,"decision_reason": string | null,"id": string,"order_id": string,"order_item_id": string,"provider_id": string | null,"reason": string,"requested_by": string | null,"status": Database["public"]['Enums']["refund_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"approver_id"?: string | null,"attempts"?: number,"completed_at"?: string | null,"created_at"?: string,"decided_at"?: string | null,"decision_reason"?: string | null,"id"?: string,"order_id": string,"order_item_id": string,"provider_id"?: string | null,"reason": string,"requested_by"?: string | null,"status"?: Database["public"]['Enums']["refund_status"],"updated_at"?: string
                  }
                  Update: {
                    "amount_paise"?: number,"approver_id"?: string | null,"attempts"?: number,"completed_at"?: string | null,"created_at"?: string,"decided_at"?: string | null,"decision_reason"?: string | null,"id"?: string,"order_id"?: string,"order_item_id"?: string,"provider_id"?: string | null,"reason"?: string,"requested_by"?: string | null,"status"?: Database["public"]['Enums']["refund_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "refunds_approver_id_fkey"
      columns: ["approver_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "refunds_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "refunds_order_item_id_fkey"
      columns: ["order_item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "refunds_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"reviews": {
                  Row: {
                    "body": string | null,"course_id": string,"created_at": string,"id": string,"rating": number,"status": Database["public"]['Enums']["post_status"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"course_id": string,"created_at"?: string,"id"?: string,"rating": number,"status"?: Database["public"]['Enums']["post_status"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "body"?: string | null,"course_id"?: string,"created_at"?: string,"id"?: string,"rating"?: number,"status"?: Database["public"]['Enums']["post_status"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"role_permissions": {
                  Row: {
                    "created_at": string,"id": string,"permission_id": string,"role_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"permission_id": string,"role_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"permission_id"?: string,"role_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_permissions_permission_id_fkey"
      columns: ["permission_id"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "role_permissions_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"roles": {
                  Row: {
                    "created_at": string,"id": string,"is_system": boolean,"key": string,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_system"?: boolean,"key": string,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_system"?: boolean,"key"?: string,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"sections": {
                  Row: {
                    "created_at": string,"id": string,"position": number,"title": string,"updated_at": string,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"position": number,"title": string,"updated_at"?: string,"version_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"position"?: number,"title"?: string,"updated_at"?: string,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sections_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "course_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"sessions_log": {
                  Row: {
                    "created_at": string,"event": Database["public"]['Enums']["session_event"],"id": string,"ip": unknown,"session_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event": Database["public"]['Enums']["session_event"],"id"?: string,"ip"?: unknown,"session_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"event"?: Database["public"]['Enums']["session_event"],"id"?: string,"ip"?: unknown,"session_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"settings": {
                  Row: {
                    "created_at": string,"id": string,"key": string,"updated_at": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"key": string,"updated_at"?: string,"value": NonNullable<Json>
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"key"?: string,"updated_at"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"takedown_reports": {
                  Row: {
                    "category": Database["public"]['Enums']["report_category"],"clock_due_at": string,"contact_email": string,"contact_name": string,"created_at": string,"details": string,"id": string,"ip": unknown,"overdue_alerted_at": string | null,"reference": string,"status": Database["public"]['Enums']["report_status"],"updated_at": string,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": Database["public"]['Enums']["report_category"],"clock_due_at": string,"contact_email": string,"contact_name": string,"created_at"?: string,"details": string,"id"?: string,"ip"?: unknown,"overdue_alerted_at"?: string | null,"reference"?: string,"status"?: Database["public"]['Enums']["report_status"],"updated_at"?: string,"url": string
                  }
                  Update: {
                    "category"?: Database["public"]['Enums']["report_category"],"clock_due_at"?: string,"contact_email"?: string,"contact_name"?: string,"created_at"?: string,"details"?: string,"id"?: string,"ip"?: unknown,"overdue_alerted_at"?: string | null,"reference"?: string,"status"?: Database["public"]['Enums']["report_status"],"updated_at"?: string,"url"?: string
                  }
                  Relationships: [
                    
                  ]
                },"templates": {
                  Row: {
                    "body": string,"category": Database["public"]['Enums']["notification_category"],"channel": Database["public"]['Enums']["notification_channel"],"created_at": string,"event": string,"id": string,"is_urgent": boolean,"locale": string,"path": string | null,"title": string,"updated_at": string,"variables": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"category": Database["public"]['Enums']["notification_category"],"channel": Database["public"]['Enums']["notification_channel"],"created_at"?: string,"event": string,"id"?: string,"is_urgent"?: boolean,"locale"?: string,"path"?: string | null,"title": string,"updated_at"?: string,"variables"?: (string)[]
                  }
                  Update: {
                    "body"?: string,"category"?: Database["public"]['Enums']["notification_category"],"channel"?: Database["public"]['Enums']["notification_channel"],"created_at"?: string,"event"?: string,"id"?: string,"is_urgent"?: boolean,"locale"?: string,"path"?: string | null,"title"?: string,"updated_at"?: string,"variables"?: (string)[]
                  }
                  Relationships: [
                    
                  ]
                },"ticket_files": {
                  Row: {
                    "created_at": string,"id": string,"message_id": string | null,"name": string,"scan_status": Database["public"]['Enums']["scan_status"],"size_bytes": number,"storage_key": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id": string,"message_id"?: string | null,"name": string,"scan_status": Database["public"]['Enums']["scan_status"],"size_bytes": number,"storage_key": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"message_id"?: string | null,"name"?: string,"scan_status"?: Database["public"]['Enums']["scan_status"],"size_bytes"?: number,"storage_key"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ticket_files_message_id_fkey"
      columns: ["message_id"]
isOneToOne: false
      referencedRelation: "ticket_messages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ticket_files_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"ticket_messages": {
                  Row: {
                    "author_id": string | null,"body": string,"created_at": string,"from_staff": boolean,"id": string,"is_internal": boolean,"ticket_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"created_at"?: string,"from_staff"?: boolean,"id"?: string,"is_internal"?: boolean,"ticket_id": string,"updated_at"?: string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"created_at"?: string,"from_staff"?: boolean,"id"?: string,"is_internal"?: boolean,"ticket_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ticket_messages_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "ticket_messages_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "tickets"
      referencedColumns: ["id"]
    }
                  ]
                },"tickets": {
                  Row: {
                    "ack_alerted_at": string | null,"ack_due_at": string,"assignee_id": string | null,"category": Database["public"]['Enums']["ticket_category"],"contact_email": string | null,"contact_name": string | null,"created_at": string,"id": string,"number": string,"priority": Database["public"]['Enums']["ticket_priority"],"resolve_alerted_at": string | null,"resolve_due_at": string,"resolved_at": string | null,"status": Database["public"]['Enums']["ticket_status"],"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ack_alerted_at"?: string | null,"ack_due_at": string,"assignee_id"?: string | null,"category": Database["public"]['Enums']["ticket_category"],"contact_email"?: string | null,"contact_name"?: string | null,"created_at"?: string,"id"?: string,"number"?: string,"priority"?: Database["public"]['Enums']["ticket_priority"],"resolve_alerted_at"?: string | null,"resolve_due_at": string,"resolved_at"?: string | null,"status"?: Database["public"]['Enums']["ticket_status"],"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "ack_alerted_at"?: string | null,"ack_due_at"?: string,"assignee_id"?: string | null,"category"?: Database["public"]['Enums']["ticket_category"],"contact_email"?: string | null,"contact_name"?: string | null,"created_at"?: string,"id"?: string,"number"?: string,"priority"?: Database["public"]['Enums']["ticket_priority"],"resolve_alerted_at"?: string | null,"resolve_due_at"?: string,"resolved_at"?: string | null,"status"?: Database["public"]['Enums']["ticket_status"],"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "tickets_assignee_id_fkey"
      columns: ["assignee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "tickets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"upload_tickets": {
                  Row: {
                    "created_at": string,"id": string,"kind": string,"name": string | null,"size_bytes": number,"storage_key": string,"target_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind": string,"name"?: string | null,"size_bytes": number,"storage_key": string,"target_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: string,"name"?: string | null,"size_bytes"?: number,"storage_key"?: string,"target_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "upload_tickets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"user_roles": {
                  Row: {
                    "created_at": string,"expires_at": string | null,"granted_by": string | null,"id": string,"reason": string,"role_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_at"?: string | null,"granted_by"?: string | null,"id"?: string,"reason": string,"role_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"expires_at"?: string | null,"granted_by"?: string | null,"id"?: string,"reason"?: string,"role_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_roles_granted_by_fkey"
      columns: ["granted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "user_roles_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_roles_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"video_assets": {
                  Row: {
                    "created_at": string,"created_by": string,"duration_s": number | null,"id": string,"lesson_id": string,"provider": string,"provider_id": string,"size_bytes": number,"status": Database["public"]['Enums']["video_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by": string,"duration_s"?: number | null,"id"?: string,"lesson_id": string,"provider"?: string,"provider_id": string,"size_bytes": number,"status"?: Database["public"]['Enums']["video_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"duration_s"?: number | null,"id"?: string,"lesson_id"?: string,"provider"?: string,"provider_id"?: string,"size_bytes"?: number,"status"?: Database["public"]['Enums']["video_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "video_assets_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "video_assets_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "lessons"
      referencedColumns: ["id"]
    }
                  ]
                },"wishlists": {
                  Row: {
                    "course_id": string,"created_at": string,"id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"created_at"?: string,"id"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "course_id"?: string,"created_at"?: string,"id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wishlists_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wishlists_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_policy":
{ Args: { "p_ip": unknown,"p_policy": string,"p_user": string }; Returns: Json
                           },
"add_video":
{ Args: { "p_ip": unknown,"p_lesson": string,"p_provider_id": string,"p_request_id": string,"p_size": number,"p_user": string }; Returns: string
                           },
"assign_role":
{ Args: { "p_actor": string,"p_expires_at": string,"p_ip": unknown,"p_reason": string,"p_request_id": string,"p_role": string,"p_user": string }; Returns: Json
                           },
"attach_provider_order":
{ Args: { "p_order": string,"p_provider_id": string }; Returns: undefined
                           },
"can_access":
{ Args: { "p_lesson": string,"p_user": string }; Returns: boolean
                           },
"catalogue_search":
{ Args: { "p_category"?: string,"p_creator"?: string,"p_featured"?: boolean,"p_language"?: string,"p_level"?: Database["public"]['Enums']["course_level"],"p_min_rating"?: number,"p_page"?: number,"p_page_size"?: number,"p_price"?: string,"p_query"?: string,"p_sort"?: string }; Returns: {
              "category_name": string,"category_slug": string,"creator_name": string,"language": string,"level": Database["public"]['Enums']["course_level"],"price_paise": number,"rating_avg": number,"slug": string,"subtitle": string,"title": string,"total": number,"validity_days": number
            }[]
                           },
"check_permission":
{ Args: { "p_permission": string,"p_user": string }; Returns: boolean
                           },
"check_session":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"check_two_step":
{ Args: { "p_user": string }; Returns: boolean
                           },
"claim_emails":
{ Args: { "p_limit": number }; Returns: {
              "address": string,"body": string,"category": Database["public"]['Enums']["notification_category"],"id": string,"path": string,"title": string,"user_id": string
            }[]
                           },
"commerce_details":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"course_detail":
{ Args: { "p_slug": string }; Returns: Json
                           },
"course_reviews":
{ Args: { "p_limit"?: number,"p_slug": string }; Returns: Json
                           },
"create_data_request":
{ Args: { "p_details": string,"p_ip": unknown,"p_kind": Database["public"]['Enums']["data_request_kind"],"p_request_id": string,"p_user": string }; Returns: Json
                           },
"create_order":
{ Args: { "p_billing": Json,"p_courses": (string)[],"p_ip": unknown,"p_request_id": string,"p_seen_total": number,"p_user": string }; Returns: Json
                           },
"create_role":
{ Args: { "p_actor": string,"p_clone": string,"p_ip": unknown,"p_name": string,"p_reason": string,"p_request_id": string }; Returns: Json
                           },
"create_ticket":
{ Args: { "p_body": string,"p_category": Database["public"]['Enums']["ticket_category"],"p_email": string,"p_files": (string)[],"p_name": string,"p_user": string }; Returns: Json
                           },
"creator_home":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"creator_list":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_slug"?: string }; Returns: {
              "course_count": number,"name": string,"slug": string
            }[]
                           },
"creator_questions":
{ Args: { "p_limit"?: number }; Returns: Json
                           },
"creator_students":
{ Args: { "p_course"?: string,"p_page"?: number }; Returns: Json
                           },
"current_policies":
{ Args: Record<PropertyKey, never>; Returns: {
              "body": string,"effective_at": string,"id": string,"kind": Database["public"]['Enums']["policy_kind"],"must_accept": boolean,"version": number
            }[]
                           },
"decide_course":
{ Args: { "p_checklist": Json,"p_checks": Json,"p_comments": Json,"p_decision": Database["public"]['Enums']["course_version_status"],"p_ip": unknown,"p_request_id": string,"p_user": string,"p_version": string }; Returns: Json
                           },
"decide_data_request":
{ Args: { "p_decision": Database["public"]['Enums']["data_request_status"],"p_ip": unknown,"p_reason": string,"p_request": string,"p_request_id": string,"p_user": string }; Returns: Json
                           },
"decide_refund":
{ Args: { "p_approve": boolean,"p_ip": unknown,"p_reason": string,"p_refund": string,"p_request_id": string,"p_user": string }; Returns: Json
                           },
"decide_report":
{ Args: { "p_decision": Database["public"]['Enums']["report_status"],"p_ip": unknown,"p_reason": string,"p_report": string,"p_request_id": string,"p_user": string }; Returns: Json
                           },
"delete_redirect":
{ Args: { "p_ip": unknown,"p_reason": string,"p_redirect": string,"p_request_id": string,"p_user": string }; Returns: Json
                           },
"drop_upload":
{ Args: { "p_id": string,"p_user": string }; Returns: undefined
                           },
"email_log":
{ Args: { "p_limit"?: number,"p_status"?: Database["public"]['Enums']["notification_status"] }; Returns: {
              "attempts": number,"created_at": string,"id": string,"last_error": string,"receiver": string,"send_at": string,"sent_at": string,"status": Database["public"]['Enums']["notification_status"],"title": string,"total": number
            }[]
                           },
"export_consents":
{ Args: { "p_actor": string,"p_ip": unknown,"p_request_id": string,"p_user": string }; Returns: Json
                           },
"file_to_open":
{ Args: { "p_asset": string,"p_user": string,"p_version": string }; Returns: string
                           },
"finish_email":
{ Args: { "p_error": string,"p_id": string,"p_outcome": string,"p_provider_id": string }; Returns: undefined
                           },
"finish_upload":
{ Args: { "p_id": string,"p_ip": unknown,"p_request_id": string,"p_scan": Database["public"]['Enums']["scan_status"],"p_user": string }; Returns: undefined
                           },
"hit_rate_limit":
{ Args: { "p_bucket": string,"p_limit": number,"p_window_seconds": number }; Returns: {
              "allowed": boolean,"retry_after_seconds": number
            }[]
                           },
"idempotency_begin":
{ Args: { "p_action": string,"p_hash": string,"p_key": string,"p_user": string }; Returns: {
              "outcome": string,"response": Json
            }[]
                           },
"idempotency_finish":
{ Args: { "p_action": string,"p_key": string,"p_response": Json,"p_user": string }; Returns: undefined
                           },
"learning_state":
{ Args: { "p_slug": string }; Returns: Json
                           },
"legal_history":
{ Args: { "p_entity": string,"p_id": string }; Returns: {
              "at": string,"by_name": string,"reason": string,"status": string
            }[]
                           },
"lesson_article":
{ Args: { "p_lesson": string }; Returns: string
                           },
"lesson_questions":
{ Args: { "p_lesson": string,"p_limit"?: number }; Returns: Json
                           },
"mark_read":
{ Args: { "p_notification": string,"p_user": string }; Returns: number
                           },
"moderate_post":
{ Args: { "p_hide": boolean,"p_id": string,"p_ip": unknown,"p_kind": string,"p_reason": string,"p_request_id": string,"p_user": string }; Returns: Json
                           },
"my_devices":
{ Args: Record<PropertyKey, never>; Returns: {
              "current": boolean,"id": string,"label": string,"last_seen_at": string
            }[]
                           },
"my_learning":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_permissions":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"my_two_step":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_video_lessons":
{ Args: Record<PropertyKey, never>; Returns: {
              "asset_id": string,"course_title": string,"duration_s": number,"lesson_id": string,"lesson_title": string,"max_bytes": number,"status": Database["public"]['Enums']["video_status"]
            }[]
                           },
"note_broken_link":
{ Args: { "p_path": string }; Returns: undefined
                           },
"note_sign_in":
{ Args: { "p_agent": string,"p_ip": unknown,"p_session": string }; Returns: undefined
                           },
"order_checked":
{ Args: { "p_order": string }; Returns: undefined
                           },
"order_to_verify":
{ Args: { "p_order": string,"p_user": string }; Returns: Json
                           },
"payments_to_check":
{ Args: { "p_limit": number }; Returns: Json
                           },
"people_with_roles":
{ Args: { "p_limit"?: number,"p_query"?: string }; Returns: {
              "full_name": string,"is_self": boolean,"masked_email": string,"roles": Json,"state": Database["public"]['Enums']["user_state"],"total": number,"user_id": string
            }[]
                           },
"post_question":
{ Args: { "p_body": string,"p_lesson": string,"p_thread": string,"p_user": string }; Returns: Json
                           },
"prepare_ticket_file":
{ Args: { "p_name": string,"p_size": number,"p_user": string }; Returns: Json
                           },
"prepare_upload":
{ Args: { "p_kind": string,"p_size": number,"p_target": string,"p_user": string }; Returns: Json
                           },
"prepare_video":
{ Args: { "p_lesson": string,"p_size": number,"p_user": string }; Returns: string
                           },
"publish_course":
{ Args: { "p_ip": unknown,"p_request_id": string,"p_user": string,"p_version": string }; Returns: Json
                           },
"publish_policy":
{ Args: { "p_ip": unknown,"p_policy": string,"p_request_id": string,"p_user": string }; Returns: Json
                           },
"record_audit":
{ Args: { "p_action": string,"p_actor": string,"p_after": Json,"p_before": Json,"p_entity": string,"p_entity_id": string,"p_ip": unknown,"p_request_id": string }; Returns: string
                           },
"record_dispute":
{ Args: { "p_event": Json,"p_payment": string,"p_state": string }; Returns: string
                           },
"record_payment":
{ Args: { "p_amount": number,"p_captured": boolean,"p_currency": string,"p_error": string,"p_event": Json,"p_fee": number,"p_payment": string,"p_provider_order": string }; Returns: string
                           },
"record_refund":
{ Args: { "p_amount": number,"p_event": Json,"p_provider_id": string,"p_refund": string,"p_state": string }; Returns: string
                           },
"refund_watched":
{ Args: { "p_refunds": (string)[] }; Returns: {
              "percent": number,"refund_id": string
            }[]
                           },
"reply_ticket":
{ Args: { "p_body": string,"p_files": (string)[],"p_internal": boolean,"p_ip": unknown,"p_request_id": string,"p_ticket": string,"p_user": string }; Returns: Json
                           },
"report_content":
{ Args: { "p_category": Database["public"]['Enums']["report_category"],"p_details": string,"p_email": string,"p_ip": unknown,"p_name": string,"p_url": string }; Returns: Json
                           },
"request_refund":
{ Args: { "p_ip": unknown,"p_item": string,"p_order": string,"p_reason": string,"p_request_id": string,"p_user": string }; Returns: Json
                           },
"resume_video":
{ Args: { "p_lesson": string,"p_size": number,"p_user": string }; Returns: Json
                           },
"revoke_certificate":
{ Args: { "p_ip": unknown,"p_public_id": string,"p_reason": string,"p_request_id": string,"p_user": string }; Returns: Json
                           },
"revoke_role":
{ Args: { "p_actor": string,"p_ip": unknown,"p_reason": string,"p_request_id": string,"p_role": string,"p_user": string }; Returns: Json
                           },
"revoke_sessions":
{ Args: { "p_device": string,"p_ip": unknown,"p_user": string }; Returns: Json
                           },
"save_course_draft":
{ Args: { "p_course": string,"p_data": Json,"p_ip": unknown,"p_request_id": string,"p_user": string }; Returns: Json
                           },
"save_incident":
{ Args: { "p_checklist": Json,"p_details": string,"p_detected_at": string,"p_incident": string,"p_ip": unknown,"p_note": string,"p_request_id": string,"p_severity": Database["public"]['Enums']["incident_severity"],"p_status": Database["public"]['Enums']["incident_status"],"p_title": string,"p_user": string }; Returns: Json
                           },
"save_note":
{ Args: { "p_at": number,"p_body": string,"p_lesson": string,"p_note": string }; Returns: string
                           },
"save_policy":
{ Args: { "p_body": string,"p_ip": unknown,"p_kind": Database["public"]['Enums']["policy_kind"],"p_material": boolean,"p_policy": string,"p_request_id": string,"p_start": string,"p_user": string }; Returns: Json
                           },
"save_progress":
{ Args: { "p_complete": boolean,"p_lesson": string,"p_position": number,"p_ranges": Json,"p_user": string }; Returns: Json
                           },
"save_redirect":
{ Args: { "p_code": number,"p_from": string,"p_ip": unknown,"p_reason": string,"p_request_id": string,"p_to": string,"p_user": string }; Returns: Json
                           },
"save_template":
{ Args: { "p_body": string,"p_ip": unknown,"p_request_id": string,"p_seen": string,"p_template": string,"p_title": string,"p_user": string }; Returns: Json
                           },
"send_test":
{ Args: { "p_ip": unknown,"p_request_id": string,"p_template": string,"p_user": string }; Returns: Json
                           },
"set_bookmark":
{ Args: { "p_at": number,"p_lesson": string,"p_on": boolean }; Returns: undefined
                           },
"set_consent":
{ Args: { "p_granted": boolean,"p_ip": unknown,"p_purpose": Database["public"]['Enums']["consent_purpose"],"p_user": string }; Returns: Json
                           },
"set_creator_address":
{ Args: { "p_slug": string }; Returns: undefined
                           },
"set_flag":
{ Args: { "p_enabled": boolean,"p_ip": unknown,"p_key": string,"p_reason": string,"p_request_id": string,"p_session": string,"p_user": string }; Returns: Json
                           },
"set_ticket_state":
{ Args: { "p_ip": unknown,"p_request_id": string,"p_state": Database["public"]['Enums']["ticket_status"],"p_ticket": string,"p_user": string }; Returns: Json
                           },
"set_wish":
{ Args: { "p_course": string,"p_on": boolean }; Returns: undefined
                           },
"sign_in_attempt":
{ Args: { "p_key": string }; Returns: {
              "allowed": boolean,"retry_after_seconds": number
            }[]
                           },
"sign_in_succeeded":
{ Args: { "p_key": string }; Returns: undefined
                           },
"signed_in_lately":
{ Args: { "p_session": string,"p_user": string }; Returns: boolean
                           },
"site_paused":
{ Args: { "p_user": string }; Returns: boolean
                           },
"site_rules":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"staff_reviews":
{ Args: { "p_hidden": boolean,"p_limit"?: number }; Returns: Json
                           },
"submit_course":
{ Args: { "p_ip": unknown,"p_price_data_until": string,"p_request_id": string,"p_topic": Database["public"]['Enums']["regulated_topic"],"p_user": string,"p_uses_ai": boolean,"p_version": string }; Returns: Json
                           },
"submit_review":
{ Args: { "p_body": string,"p_course": string,"p_rating": number,"p_user": string }; Returns: Json
                           },
"support_details":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"touch_session":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"unpublish_course":
{ Args: { "p_ip": unknown,"p_reason": string,"p_request_id": string,"p_user": string,"p_version": string }; Returns: Json
                           },
"update_role":
{ Args: { "p_actor": string,"p_add": (string)[],"p_ip": unknown,"p_reason": string,"p_remove": (string)[],"p_request_id": string,"p_role": string }; Returns: Json
                           },
"upload_ticket":
{ Args: { "p_id": string,"p_user": string }; Returns: Json
                           },
"use_session":
{ Args: { "p_session": string,"p_user": string }; Returns: boolean
                           },
"verify_certificate":
{ Args: { "p_public_id": string }; Returns: Json
                           },
"video_of_upload":
{ Args: { "p_asset": string,"p_user": string }; Returns: string
                           },
"video_to_play":
{ Args: { "p_lesson": string,"p_user": string }; Returns: string
                           },
"video_totals":
{ Args: Record<PropertyKey, never>; Returns: Json
                           }
          }
          Enums: {
            "asset_kind": "document"|"slides"|"caption"|"resource","consent_purpose": "marketing_email","content_result": "pending"|"passed"|"failed","content_rule": "topic"|"ai_label"|"claims"|"recognition"|"testimonials"|"regulated_topic"|"market_data","course_level": "beginner"|"intermediate"|"advanced"|"all_levels","course_status": "draft"|"published"|"unpublished"|"archived","course_version_status": "draft"|"submitted"|"changes_requested"|"approved"|"published"|"unpublished"|"archived","data_request_kind": "access"|"correct"|"erase"|"nominate","data_request_status": "received"|"in_progress"|"completed"|"rejected","enrollment_status": "active"|"ended"|"refunded","incident_severity": "low"|"medium"|"high"|"critical","incident_status": "open"|"contained"|"closed","job_status": "queued"|"running"|"done"|"failed","ledger_kind": "asset"|"liability"|"income"|"expense","lesson_type": "video"|"pdf"|"article"|"slides","notification_category": "security"|"courses"|"marketing","notification_channel": "in_app"|"email","notification_status": "queued"|"sending"|"sent"|"failed"|"skipped","order_status": "created"|"pending"|"paid"|"failed"|"expired"|"part_refunded"|"refunded"|"disputed","payment_status": "captured"|"failed","policy_kind": "terms"|"privacy"|"cookies"|"refund"|"creator_agreement"|"copyright"|"community","post_status": "published"|"hidden","refund_status": "requested"|"approved"|"rejected"|"processing"|"completed"|"failed","regulated_topic": "finance"|"health"|"law","report_category": "court_order"|"intimate_imagery"|"copyright"|"impersonation"|"unlawful_content","report_status": "received"|"under_review"|"removed"|"rejected"|"appealed","scan_status": "pending"|"clean"|"infected"|"failed","session_event": "signed_in"|"signed_out"|"replaced"|"revoked","ticket_category": "payment"|"access"|"content"|"exam"|"certificate"|"privacy"|"abuse"|"other","ticket_priority": "normal"|"high","ticket_status": "new"|"acknowledged"|"assigned"|"in_progress"|"waiting_user"|"resolved"|"closed","user_state": "pending"|"active"|"suspended"|"banned"|"deletion_requested"|"deleted","video_status": "uploading"|"processing"|"ready"|"failed"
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
            "asset_kind": ["document", "slides", "caption", "resource"],"consent_purpose": ["marketing_email"],"content_result": ["pending", "passed", "failed"],"content_rule": ["topic", "ai_label", "claims", "recognition", "testimonials", "regulated_topic", "market_data"],"course_level": ["beginner", "intermediate", "advanced", "all_levels"],"course_status": ["draft", "published", "unpublished", "archived"],"course_version_status": ["draft", "submitted", "changes_requested", "approved", "published", "unpublished", "archived"],"data_request_kind": ["access", "correct", "erase", "nominate"],"data_request_status": ["received", "in_progress", "completed", "rejected"],"enrollment_status": ["active", "ended", "refunded"],"incident_severity": ["low", "medium", "high", "critical"],"incident_status": ["open", "contained", "closed"],"job_status": ["queued", "running", "done", "failed"],"ledger_kind": ["asset", "liability", "income", "expense"],"lesson_type": ["video", "pdf", "article", "slides"],"notification_category": ["security", "courses", "marketing"],"notification_channel": ["in_app", "email"],"notification_status": ["queued", "sending", "sent", "failed", "skipped"],"order_status": ["created", "pending", "paid", "failed", "expired", "part_refunded", "refunded", "disputed"],"payment_status": ["captured", "failed"],"policy_kind": ["terms", "privacy", "cookies", "refund", "creator_agreement", "copyright", "community"],"post_status": ["published", "hidden"],"refund_status": ["requested", "approved", "rejected", "processing", "completed", "failed"],"regulated_topic": ["finance", "health", "law"],"report_category": ["court_order", "intimate_imagery", "copyright", "impersonation", "unlawful_content"],"report_status": ["received", "under_review", "removed", "rejected", "appealed"],"scan_status": ["pending", "clean", "infected", "failed"],"session_event": ["signed_in", "signed_out", "replaced", "revoked"],"ticket_category": ["payment", "access", "content", "exam", "certificate", "privacy", "abuse", "other"],"ticket_priority": ["normal", "high"],"ticket_status": ["new", "acknowledged", "assigned", "in_progress", "waiting_user", "resolved", "closed"],"user_state": ["pending", "active", "suspended", "banned", "deletion_requested", "deleted"],"video_status": ["uploading", "processing", "ready", "failed"]
          }
        }
} as const
