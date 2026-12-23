import { useRef } from 'react';

/**
 * Accessible 6-box OTP digit input with auto-advance, backspace nav, and paste support.
 */
export function OtpBoxInput({ value = '', onChange, length = 6, idPrefix = 'otp' }) {
  const inputsRef = useRef([]);
  const digits = String(value).replace(/\D/g, '').slice(0, length).split('');

  function emit(nextDigits) {
    onChange(nextDigits.join('').slice(0, length));
  }

  function handleChange(idx, raw) {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[idx] = '';
      emit(next);
      return;
    }

    const next = [...digits];
    // Handle multi-digit paste/autofill
    for (let i = 0; i < clean.length && idx + i < length; i += 1) {
      next[idx + i] = clean[i];
    }
    emit(next);

    const focusIdx = Math.min(length - 1, idx + clean.length);
    inputsRef.current[focusIdx]?.focus();
  }

  function handleKeyDown(idx, e) {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputsRef.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      inputsRef.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < length - 1) {
      inputsRef.current[idx + 1]?.focus();
    }
  }

  function handlePaste(e) {
    const pasted = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, length);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    const focusIdx = Math.min(length - 1, pasted.length - 1);
    inputsRef.current[focusIdx]?.focus();
  }

  return (
    <div className="grid grid-cols-6 gap-2" onPaste={handlePaste}>
      {Array.from({ length }).map((_, idx) => (
        <input
          key={idx}
          ref={(el) => {
            inputsRef.current[idx] = el;
          }}
          id={`${idPrefix}-${idx}`}
          type="text"
          inputMode="numeric"
          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
          maxLength={length}
          aria-label={`OTP digit ${idx + 1}`}
          value={digits[idx] || ''}
          onChange={(e) => handleChange(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          className="h-12 w-full rounded-xl border border-navy/20 bg-white text-center text-lg font-bold text-navy shadow-sm focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/30"
        />
      ))}
    </div>
  );
}
