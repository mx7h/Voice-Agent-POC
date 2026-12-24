const DIGIT_WORD = "(?:zero|oh|nought|one|two|three|four|five|six|seven|eight|nine)";

/** One digit, written or spoken, perhaps said as "double nine" or "triple five". */
const UNIT = `(?:\\b(?:double|triple)[\\s-]*)?(?:\\d|\\b${DIGIT_WORD}\\b)`;

/** Digits that follow each other with nothing but the punctuation of a number in between. */
const DIGIT_RUN = new RegExp(`\\+?${UNIT}(?:[\\s().,-]*${UNIT})*`, "gi");

const SHORTEST_PHONE_NUMBER = 7;

const countDigits = (run: string) => {
  const single = run.match(new RegExp(`\\d|${DIGIT_WORD}`, "gi"))?.length ?? 0;
  const double = run.match(/double/gi)?.length ?? 0;
  const triple = run.match(/triple/gi)?.length ?? 0;

  return single + double + 2 * triple;
};

/**
 * Takes phone numbers out of text before it is stored. It would rather remove too much, such as a
 * long order number, than keep somebody's number.
 */
export const removePhoneNumbers = (text: string) =>
  text.replace(DIGIT_RUN, (run) =>
    countDigits(run) >= SHORTEST_PHONE_NUMBER ? "[number removed]" : run,
  );
