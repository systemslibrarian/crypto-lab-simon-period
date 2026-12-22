"""The lab's toy permutation and one simulated Simon measurement, for this classroom game only.

permutation(n, key) shuffles the numbers 0 to 2**n - 1 with Fisher-Yates. Its random numbers come from
SHA-256(label + key + counter), in the same way as on the page, so one key gives the same table here and
there. It is a teaching toy: a 5- or 6-bit table that anyone can print in full.

measure(f, n, randbelow) is one round of Simon's algorithm on the function table f, computed exactly from
the amplitudes, not by a shortcut. A real quantum computer is not involved.
"""

import hashlib

LABEL = b"crypto-lab-simon-period/prp/v1"


def _stream(key, length):
    """SHA-256(label + key + counter) for counter 0, 1, 2, ..., cut to `length` bytes."""
    out = bytearray()
    counter = 0
    while len(out) < length:
        out += hashlib.sha256(LABEL + key + counter.to_bytes(4, "big")).digest()
        counter += 1
    return bytes(out[:length])


def permutation(n, key):
    """A permutation of 0 .. 2**n - 1, the same table that the page derives from this key."""
    size = 1 << n
    data = _stream(key, size * 8 + 64)
    position = 0
    table = list(range(size))
    for i in range(size - 1, 0, -1):
        bound = i + 1
        limit = (1 << 32) // bound * bound  # rejection sampling: no index is more likely than another
        while True:
            word = int.from_bytes(data[position:position + 4], "big")
            position += 4
            if word < limit:
                break
        j = word % bound
        table[i], table[j] = table[j], table[i]
    return table


def dot(a, b):
    """The GF(2) inner product a . b: the parity of the bits that a and b share."""
    return bin(a & b).count("1") & 1


def measure(f, n, randbelow):
    """One round of Simon's algorithm on f. Returns the measured y, a whole number from 0 to 2**n - 1.

    Reading the output register gives the value w with probability (inputs x with f(x) = w) / 2**n, which is the
    same as taking the value of one uniform input. It leaves an equal superposition of that class of inputs. The
    final Hadamard gives outcome y the amplitude sum((-1)**(x . y) for x in the class) / sqrt(len(class) * 2**n).
    The squared sums are whole numbers that add up to len(class) * 2**n, so the outcome is drawn exactly.
    """
    size = 1 << n
    seen = randbelow(size)
    members = [x for x in range(size) if f[x] == f[seen]]
    weights = [sum(-1 if dot(x, y) else 1 for x in members) ** 2 for y in range(size)]
    draw = randbelow(len(members) * size)
    for y, weight in enumerate(weights):
        if draw < weight:
            return y
        draw -= weight
    raise AssertionError("the weights do not add up")
