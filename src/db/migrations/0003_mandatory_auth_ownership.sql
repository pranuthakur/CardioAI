ALTER TABLE "assessment_history" ALTER COLUMN "session_id_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "assessment_history" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "assessment_history" ADD CONSTRAINT "assessment_history_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assessment_history_user_created_idx" ON "assessment_history" USING btree ("user_id","created_at");