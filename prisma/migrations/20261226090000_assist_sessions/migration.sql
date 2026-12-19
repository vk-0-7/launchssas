-- CreateTable
CREATE TABLE "lms_assist_session" (
    "taskId" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'requested',
    "kind" TEXT,
    "note" TEXT,
    "result" TEXT,
    "frame" TEXT,
    "frameAt" TIMESTAMP(3),
    "pageUrl" TEXT,
    "viewerAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lms_assist_session_pkey" PRIMARY KEY ("taskId")
);

-- CreateTable
CREATE TABLE "lms_assist_input" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "x" INTEGER,
    "y" INTEGER,
    "text" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lms_assist_input_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lms_assist_session_state_idx" ON "lms_assist_session"("state");

-- CreateIndex
CREATE INDEX "lms_assist_input_taskId_createdAt_idx" ON "lms_assist_input"("taskId", "createdAt");

-- AddForeignKey
ALTER TABLE "lms_assist_session" ADD CONSTRAINT "lms_assist_session_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "lms_directory_task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_assist_input" ADD CONSTRAINT "lms_assist_input_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "lms_assist_session"("taskId") ON DELETE CASCADE ON UPDATE CASCADE;
