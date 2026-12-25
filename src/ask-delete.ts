/**
 * "Throw this away?" asked in pictures, for children who can't read. Covers the
 * card with a big keep button and a big bin. Keep sits on the side where the
 * delete button was, so a child tapping there again keeps their picture.
 */
export function askDelete(
  card: HTMLElement,
  name: string,
  onDelete: () => void,
): void {
  const choices = document.createElement("div");
  choices.className = "ask-delete";

  function choice(label: string, meaning: string, act: () => void): void {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.title = meaning;
    b.setAttribute("aria-label", meaning);
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      choices.remove();
      act();
    });
    choices.appendChild(b);
  }

  choice("🗑️", `Throw away ${name}`, onDelete);
  choice("↩️", `Keep ${name}`, () => {});
  card.appendChild(choices);
}
