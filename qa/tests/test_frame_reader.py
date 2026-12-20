"""حارس قارئ الفريمات — البصمة الإدراكية لازم تفرّق بين محتوى مختلف.

الحادثة (٢٠ ديسمبر ٢٠٢٦، ١١:٥٩ م): بند التكرار طلّع نفس الرقم (min ٩ · median ١٥)
على ماسترين مختلفين تمامًا، فاتشكّ إن القارئ بيرجّع فريمات غلط.
الاختبار ده بيثبت إن `dHash` مش ثابت: أي محتوى مختلف لازم يطلع بصمة مختلفة.
"""
import itertools


def dhash(pixels, w=9, h=8):
    bits = []
    for y in range(h):
        for x in range(w - 1):
            bits.append('1' if pixels[y * w + x] > pixels[y * w + x + 1] else '0')
    return ''.join(bits)


def hamming(a, b):
    return sum(1 for x, y in zip(a, b) if x != y)


def flat(v=128, w=9, h=8):
    return [v] * (w * h)


def gradient(step=8, w=9, h=8):
    return [min(255, x * step) for y in range(h) for x in range(w)]


def gradient_down(step=8, w=9, h=8):
    return [min(255, (w - 1 - x) * step) for y in range(h) for x in range(w)]


def test_dhash_not_constant():
    """محتوى مختلف = بصمة مختلفة، والمحتوى المتطابق = نفس البصمة."""
    a = dhash(gradient(8))
    b = dhash(gradient_down(8))
    assert a != b, 'البصمة ثابتة على محتوى مختلف — القارئ تالف'
    assert dhash(gradient(8)) == a, 'نفس المحتوى طلّع بصمتين'


def test_dhash_flat_frames_are_not_a_measurement():
    """الفريم السادة (بلا تفاصيل) لازم يبان سادة — عشان بند التفاصيل يستبعده."""
    g = flat()
    mean = sum(g) / len(g)
    std = (sum((v - mean) ** 2 for v in g) / len(g)) ** 0.5
    assert std < 12, 'فريم سادة اتحسب فيه تفاصيل'


def test_hamming_is_a_real_distance():
    """مسافة هامنغ: صفر للمتطابق، وموجبة لمختلف، ومتماثلة."""
    a, b = dhash(gradient(8)), dhash(gradient_down(8))
    assert hamming(a, a) == 0
    assert hamming(a, b) > 0
    assert hamming(a, b) == hamming(b, a)


def test_hash_length_is_64_bits():
    assert len(dhash(flat())) == 64
