CREATE TABLE "daily_lessons" (
	"day" text NOT NULL,
	"course" text NOT NULL,
	"completed" integer NOT NULL,
	CONSTRAINT "daily_lessons_day_course_pk" PRIMARY KEY("day","course")
);
--> statement-breakpoint
CREATE TABLE "device_days" (
	"device_id" uuid NOT NULL,
	"day" text NOT NULL,
	"course" text NOT NULL,
	CONSTRAINT "device_days_device_id_day_course_pk" PRIMARY KEY("device_id","day","course")
);
--> statement-breakpoint
CREATE TABLE "devices" (
	"id" uuid PRIMARY KEY NOT NULL,
	"token_hash" text NOT NULL,
	"guest_id" uuid NOT NULL,
	"platform" text NOT NULL,
	"app_version" text NOT NULL,
	"locale" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	"first_day" text NOT NULL,
	"last_seen_day" text NOT NULL,
	"statistics_consent" boolean DEFAULT false NOT NULL,
	"statistics_version" text,
	"statistics_at" timestamp with time zone,
	"ads_consent" boolean DEFAULT false NOT NULL,
	"ads_version" text,
	"ads_at" timestamp with time zone,
	CONSTRAINT "devices_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "devices_guest_id_unique" UNIQUE("guest_id")
);
--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "claimed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "device_id" uuid;--> statement-breakpoint
ALTER TABLE "device_days" ADD CONSTRAINT "device_days_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_guest_id_users_id_fk" FOREIGN KEY ("guest_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sessions_device_id" ON "sessions" USING btree ("device_id");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_credentials" CHECK (("users"."email" is null) = ("users"."password_hash" is null));