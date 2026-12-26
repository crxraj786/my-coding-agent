/**
 * Test-phase access switch.
 *
 * While `true`, every car, cosmetic, upgrade, career chapter and career event is open, and coins are
 * topped up, so the whole game can be tested end to end. Nothing is removed: the lock, star, coin and
 * mission systems are still in the code and still covered by tests. Set this to `false` to bring those
 * gates back exactly as they were built.
 */
export const UNLOCK_ALL = true;
