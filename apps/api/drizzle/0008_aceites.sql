CREATE TABLE "account_consents" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"adult_at" timestamp with time zone,
	"terms_version" text,
	"terms_at" timestamp with time zone,
	"marketing" boolean DEFAULT false NOT NULL,
	"marketing_version" text,
	"marketing_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "account_consents" ADD CONSTRAINT "account_consents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;