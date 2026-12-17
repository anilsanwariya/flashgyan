-- RAS Mains answer writing (after 20261231170000_answer_writing_model_answers):
-- sending answer copies through the Telegram bot. A student's copy being
-- collected in the bot (what it's for and the pages so far); the website makes
-- and sends the copy when they tap Send. Rows older than an hour are dropped by
-- the bot. Safe to run again. Service role only (the bot and server functions).
CREATE TABLE IF NOT EXISTS public.bot_copy_sessions (
  chat_id bigint PRIMARY KEY,
  -- "title": waiting for a full answer sheet's name; "pages": collecting pages.
  step text NOT NULL DEFAULT 'pages' CHECK (step IN ('title', 'pages')),
  -- { kind: "daily", question_id } | { kind: "paper", title } | { kind: "test", test_id }
  target jsonb NOT NULL,
  label text NOT NULL DEFAULT '',
  -- [{ file_id, kind, message_id }]
  files jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.bot_copy_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bot_copy_sessions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.bot_copy_sessions TO service_role;

-- Adds a page to a chat's open copy in one step, so an album's photos (sent
-- at the same moment) are all kept. Returns the number of pages, -1 when no
-- copy is collecting pages, 0 when it is full. A page already added (Telegram
-- sending the same update twice) is not added again.
CREATE OR REPLACE FUNCTION public.bot_copy_add_file(p_chat_id bigint, p_file jsonb, p_max integer)
RETURNS integer
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  n integer;
BEGIN
  SELECT jsonb_array_length(files) INTO n
  FROM public.bot_copy_sessions
  WHERE chat_id = p_chat_id AND step = 'pages'
  FOR UPDATE;
  IF n IS NULL THEN
    RETURN -1;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.bot_copy_sessions
    WHERE chat_id = p_chat_id
      AND files @> jsonb_build_array(jsonb_build_object('message_id', p_file->'message_id'))
  ) THEN
    RETURN n;
  END IF;
  IF n >= p_max THEN
    RETURN 0;
  END IF;
  UPDATE public.bot_copy_sessions
  SET files = files || jsonb_build_array(p_file), updated_at = now()
  WHERE chat_id = p_chat_id;
  RETURN n + 1;
END;
$$;

REVOKE ALL ON FUNCTION public.bot_copy_add_file(bigint, jsonb, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bot_copy_add_file(bigint, jsonb, integer) TO service_role;
