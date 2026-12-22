def dot(a: int, b: int) -> int:
    """y . s over GF(2): 1 when a and b share an odd number of 1 bits, else 0."""
    return bin(a & b).count("1") % 2


def recover(oracle) -> int:
    n = oracle.info()["n"]  # 6: every measurement and the period have 6 bits

    y = oracle.measure()  # one round of Simon's algorithm: a whole number from 0 to 63
    print("one measurement:", format(y, "06b"))

    # Every measurement y is one equation about the period s: dot(y, s) == 0.
    # TODO: collect equations until they leave exactly one non-zero s, solve for it, and return it.
    # For now this returns 0, which is never a period.
    return 0
