-- Analysis is separate from opportunity rows so lists never load report bodies.
CREATE TABLE "ReferenceExpansion" (
    "nicheId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReferenceExpansion_pkey" PRIMARY KEY ("nicheId")
);

ALTER TABLE "ReferenceExpansion" ADD CONSTRAINT "ReferenceExpansion_nicheId_fkey"
    FOREIGN KEY ("nicheId") REFERENCES "Niche"("id") ON DELETE CASCADE ON UPDATE CASCADE;
