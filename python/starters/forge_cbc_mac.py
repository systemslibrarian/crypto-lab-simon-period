def recover(oracle) -> int:
    """Paste your program from the first exercise here. It returns the period of f."""
    return 0


def forge(oracle) -> tuple[bytes, bytes]:
    info = oracle.info()
    print(info)
    s = recover(oracle)  # the period of f(b, m) = MAC(alpha_b, m), a 6-bit number
    print("period:", format(s, "06b"))

    # A message is two blocks, one byte each: alpha0 or alpha1, then a 5-bit block from 0 to 31.
    # You may ask for one real tag. The tag is 1 byte, a 5-bit value.
    message = bytes([info["alpha0"], 0])
    tag = oracle.tag(message)
    print("the tag of", list(message), "is", tag[0])

    # The input of f is the 6-bit number 32 * b + m: bit 5 is b, bits 4 to 0 are m.
    # TODO: use the period s to give this tag to a message that you never sent to oracle.tag().
    # For now this returns the message that you asked about, which is not a forgery.
    return message, tag
