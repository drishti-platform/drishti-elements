<!--
  Drishti Elements

  Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
  All rights reserved.

  PROPRIETARY.

  This file is the proprietary property of Ashutosh Sinha.
  Copying, use, modification or distribution of this file, via any medium,
  is not permitted except with the express prior written permission of the
  copyright holder.

  See the LICENSE file in the root of this repository.
-->
## When to use

Use it when a value has a fixed shape: an account code, a phone number, a date written as digits. In the mask `9` is a digit, `A` a letter, `*` either, and every other
character is a mark put in for the reader. For free text, or a number that is calculated with, use a plain field or a number input.

## Accessibility

It is an ordinary text box whose description names the shape. The marks are filled in as the reader types or pastes and the caret stays after the same character; Backspace
just after a mark removes the character before it. Leaving an incomplete or missing required value marks the field invalid and says how many characters are wanted.
