def recover(oracle) -> int:
    n = oracle.info()["n"]

    # Every measurement y is one linear equation about the period s over GF(2):
    # the XOR of the bits of s where y has a 1 is 0.
    # rows[p] is an equation that contains bit p, and no other equation contains bit p.
    rows = {}
    while len(rows) < n - 1:
        y = oracle.measure()
        for p, row in rows.items():
            if (y >> p) & 1:
                y ^= row  # remove bit p with the equation that owns it
        if y == 0:
            continue  # y = 0, or a mix of earlier equations: nothing new, measure again
        top = y.bit_length() - 1  # no other equation contains this bit
        for p in rows:
            if (rows[p] >> top) & 1:
                rows[p] ^= y  # keep the older equations free of the new bit
        rows[top] = y

    # n - 1 independent equations leave one bit of s free. The other bits follow from it.
    free = next(bit for bit in range(n) if bit not in rows)
    s = 1 << free  # s = 0 solves every equation too, so the free bit must be 1
    for p, row in rows.items():
        if (row >> free) & 1:  # this equation says: bit p of s equals the free bit
            s |= 1 << p
    return s
