CREATE TABLE "events" (
	"user_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"seq" integer GENERATED ALWAYS AS IDENTITY (sequence name "events_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"kind" text NOT NULL,
	"time_zone" text,
	"entry" jsonb,
	"receipt" jsonb,
	CONSTRAINT "events_user_id_event_id_pk" PRIMARY KEY("user_id","event_id")
);
--> statement-breakpoint
CREATE TABLE "lesson_versions" (
	"version" text PRIMARY KEY NOT NULL,
	"lesson_id" text NOT NULL,
	"course" text NOT NULL,
	"body" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "review_cards" (
	"user_id" uuid NOT NULL,
	"course" text NOT NULL,
	"item_id" text NOT NULL,
	"box" integer NOT NULL,
	"due_on" text NOT NULL,
	"last_reviewed_on" text,
	CONSTRAINT "review_cards_user_id_course_item_id_pk" PRIMARY KEY("user_id","course","item_id")
);
--> statement-breakpoint
CREATE TABLE "study_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"time_zone" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "weekly_goals" (
	"user_id" uuid NOT NULL,
	"course" text NOT NULL,
	"days" integer NOT NULL,
	CONSTRAINT "weekly_goals_user_id_course_pk" PRIMARY KEY("user_id","course")
);
--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_cards" ADD CONSTRAINT "review_cards_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_profiles" ADD CONSTRAINT "study_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekly_goals" ADD CONSTRAINT "weekly_goals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_user_seq" ON "events" USING btree ("user_id","seq");