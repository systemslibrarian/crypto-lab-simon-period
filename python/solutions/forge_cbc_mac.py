def recover(oracle) -> int:
    """The program of the first exercise: Simon measurements, then the one non-zero solution."""
    n = oracle.info()["n"]
    rows = {}
    while len(rows) < n - 1:
        y = oracle.measure()
        for p, row in rows.items():
            if (y >> p) & 1:
                y ^= row
        if y == 0:
            continue
        top = y.bit_length() - 1
        for p in rows:
            if (rows[p] >> top) & 1:
                rows[p] ^= y
        rows[top] = y
    free = next(bit for bit in range(n) if bit not in rows)
    s = 1 << free
    for p, row in rows.items():
        if (row >> free) & 1:
            s |= 1 << p
    return s


def forge(oracle) -> tuple[bytes, bytes]:
    info = oracle.info()
    s = recover(oracle)

    # The period is (1, delta): bit 5 swaps alpha0 and alpha1, bits 4 to 0 are delta.
    delta = s & ((1 << info["block_bits"]) - 1)

    # One real tag: the tag of alpha0 followed by m.
    m = 5
    tag = oracle.tag(bytes([info["alpha0"], m]))

    # f(1, m XOR delta) = f(0, m): alpha1 followed by (m XOR delta) has the same tag.
    # It is a new message, because its first block is alpha1.
    forged = bytes([info["alpha1"], m ^ delta])
    return forged, tag
