-- Códigos valem 15 minutos: os pendentes são descartados para a coluna nova entrar.
DELETE FROM "verification_codes";--> statement-breakpoint
CREATE TABLE "known_devices" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "verification_codes" DROP CONSTRAINT "verification_codes_email_hash_purpose_pk";--> statement-breakpoint
ALTER TABLE "verification_codes" ADD COLUMN "request_hash" text PRIMARY KEY NOT NULL;--> statement-breakpoint
ALTER TABLE "known_devices" ADD CONSTRAINT "known_devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "known_devices_user_id" ON "known_devices" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_codes_email" ON "verification_codes" USING btree ("email_hash","purpose");