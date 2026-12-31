---
name: CareerPilot
description: A dark room with one warm lamp and cool steel light.
colors:
  background: "#050607"
  foreground: "#eceae4"
  card: "#121315"
  popover: "#17191c"
  muted-foreground: "#a3a6ad"
  secondary: "#24272b"
  border: "#282b30"
  input: "#656a73"
  primary: "#a9b9d0"
  lamp: "#f4b63f"
  progress: "#93a8c6"
  destructive: "#f59a8f"
  success: "#9ccfb0"
  chart: "#5f8ad0"
  chart-alt: "#c98416"
typography:
  page-title:
    fontFamily: "Red Hat Display, system-ui, sans-serif"
    fontWeight: 300
  section-title:
    fontFamily: "Red Hat Display, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 400
  body:
    fontFamily: "Red Hat Display, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
rounded:
  md: "14px"
  lg: "22px"
  xl: "24px"
---

# Design

The source of truth is `src/app/globals.css`. Change a token there, then update this file. There is only a dark theme.

## Colour

- **Steel** (`primary`, the `steel` utility) marks what you can press. One steel button per view; other actions are outlined or plain text.
- **Lamp** gold marks now: today, this week, a running timer, a finished tick, the level you need. Do not use it as decoration.
- Red, green and gold text always come with a word. Colour never carries the meaning alone.
- `chart` and `chart-alt` were checked for colour blindness against the card. Check again before changing them.

## Type

Light and large for headlines, regular for everything else. Emphasis is weight 500 at most. Sentence case everywhere, and no small labels in capitals.

## Surfaces

- The page itself is the first surface. Put text straight on it before reaching for a card.
- `glass` is a quiet card without a border. `glass-lit` is for the few things worth looking at first. `glass-float` is for what content scrolls under.
- Separate rows with hairlines. Avoid a bordered box inside a card.
- The road at sunset (`components/landscape.tsx`) stands for the user's goal. Use it for that only.

## Layout

- Pages use the full width of the window, with a small margin. Only running text keeps a readable line.
- Pages run along the top. Profile, settings and log out are under the user's name.
- On a phone the daily pages are in a floating bar, and its menu opens a drawer with everything.
- Today: headline, today's tasks, three cards, the week, then plain columns.

## Words

- Headlines say something: "About three hours left today", not "Dashboard".
- Suggestions sound like a person, give one thing to decide, and show what will change before the button.
- Only real numbers. When there is nothing to show, say what will appear and how to start.

## Motion

Short and in answer to an action. `prefers-reduced-motion` turns it off.
