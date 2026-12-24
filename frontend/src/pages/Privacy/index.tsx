const sections: { title: string; points: string[] }[] = [
  {
    title: "Voice calls",
    points: [
      "To run a call, your voice is sent to LiveKit (the connection), Deepgram (speech to text and the spoken replies) and Groq (the language model that understands your order). We do not record or store the audio.",
      "What you and the assistant say is kept as text, with the actions the assistant took, and is deleted after 90 days. Numbers that look like phone numbers are removed from that text before it is saved.",
      "Figures about each call are kept: when it was, how long it took, how it ended and whether an order was placed, linked to your account and the restaurant.",
    ],
  },
  {
    title: "Your account",
    points: [
      "Your name and email address, and your picture if you sign in with Google.",
      "If you use a password, only a scrambled form of it (a hash) is stored.",
      "The phone number of your last order, to fill in the next one, and when you last signed in.",
      "A sign-in ends after 7 days without use, and after 30 days at the latest. A cookie keeps you signed in and is used for nothing else.",
    ],
  },
  {
    title: "Orders",
    points: [
      "Each order keeps the dishes, the price, the restaurant and your name and phone number.",
      "A cart that is not used is deleted after 30 minutes.",
    ],
  },
  {
    title: "On your device",
    points: [
      "Your browser remembers your carts, your recent orders and the name and phone number you typed, until you sign out or clear its data.",
    ],
  },
  {
    title: "Who can see it",
    points: [
      "The people who run this website can see orders and what was said in calls.",
      "Your network address is counted for a short time, to stop misuse.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4">
      <div>
        <h1 className="text-2xl font-semibold">Privacy</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          What this website keeps about you, and for how long.
        </p>
      </div>

      {sections.map(({ title, points }) => (
        <section key={title}>
          <h2 className="font-semibold">{title}</h2>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-base leading-relaxed">
            {points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
