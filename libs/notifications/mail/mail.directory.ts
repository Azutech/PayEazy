/**
 * What sending mail needs to know about customers. The service that owns them
 * provides it, so this library never reads a database.
 */
export abstract class MailDirectory {
  /** Null if there is no such customer. */
  abstract findEmail(userId: string): Promise<string | null>;

  /** Makes a new code. Null if the customer has nothing left to verify. */
  abstract issueCode(
    userId: string,
  ): Promise<{ email: string; code: string } | null>;
}
