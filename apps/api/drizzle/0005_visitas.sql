CREATE TABLE "claimed_visits" (
	"visit_id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid,
	"claimed_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "visit_id" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "claimed_visits" ADD CONSTRAINT "claimed_visits_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;