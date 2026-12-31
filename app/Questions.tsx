import type { AgentInputRequest, AgentAnswer } from "@fal-ai/client";
export function Questions({
  input,
  send,
}: {
  input: AgentInputRequest;
  send: (answer: AgentAnswer, label: string) => void;
}) {
  if (input.kind === "approval")
    return (
      <section className="questions">
        <strong>{input.prompt}</strong>
        <div className="actions">
          {input.accepted_answers.map((decision) => (
            <button
              key={decision}
              onClick={() => send({ kind: "approval", decision }, decision)}
            >
              {decision === "approve" ? "Approve" : "Reject"}
            </button>
          ))}
        </div>
      </section>
    );
  return (
    <form
      className="questions"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const answers = input.questions.map((q) => ({
          question_id: q.id,
          selected_option_ids: form.getAll("choice" + q.id).map(String),
          text: String(form.get("text" + q.id) || "").trim() || undefined,
        }));
        if (answers.some((a) => !a.text && !a.selected_option_ids.length)) {
          e.currentTarget.querySelector("output")!.textContent =
            "Please answer each question.";
          return;
        }
        send(
          { kind: "answers", answers },
          answers
            .map((a, i) =>
              [
                ...input.questions[i].options
                  .filter((o) => a.selected_option_ids.includes(o.id))
                  .map((o) => o.label),
                a.text,
              ]
                .filter(Boolean)
                .join(", "),
            )
            .join(" · "),
        );
      }}
    >
      <strong>{input.prompt}</strong>
      {input.questions.map((q) => (
        <fieldset key={q.id}>
          <legend>{q.text}</legend>
          {q.options.map((o) => (
            <label key={o.id}>
              <input
                type={q.multiple ? "checkbox" : "radio"}
                name={"choice" + q.id}
                value={o.id}
              />{" "}
              {o.label} {o.description && <small>{o.description}</small>}
            </label>
          ))}
          {q.allow_text && (
            <input
              type="text"
              aria-label={q.text}
              placeholder="Your answer"
              name={"text" + q.id}
              maxLength={2000}
            />
          )}
        </fieldset>
      ))}
      <output role="alert" />
      <button className="dark">Continue</button>
    </form>
  );
}
