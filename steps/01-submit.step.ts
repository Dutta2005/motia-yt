import { ApiRouteConfig } from "motia";

//Step 1: Accept channel name and email to start the workflow
export const config: ApiRouteConfig = {
    name: "SubmitChannel",
    type: "api",
    path: "/submit",
    method: "POST",
    emits: ['yt.submit'],
};

interface SubmitRequest {
    channel: string;
    email: string;
}

export const handler = async (req: any, {emit, logger, state}: any) => {
    try {
        logger.info("Received /submit request", {body: req.body});
        const { channel, email }: SubmitRequest = req.body;
        if (!channel || !email) {
            logger.warn("Missing channel or email in request", {body: req.body});
            return {
                status: 400,
                body: { error: "Channel and email are required." },
            };
        }

        // validate email format (simple regex)
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            logger.warn("Invalid email format", {email});
            return {
                status: 400,
                body: { error: "Invalid email format." },
            };
        }

        const jobId = `job-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

        await state.set(`jobs: ${jobId}`, {
            jobId,
            channel,
            email,
            status: "queued",
            createdAt: new Date().toISOString(),
        });

        logger.info('Job created', {jobId, channel, email});

        await emit({
            topic: 'yt.submit',
            data: { jobId, channel, email },
        });

        return {
            status: 202,
            body: { success: true, jobId, message: "Your request has been queued. You will get an email soon with improved suggestion for your youtube videos." },
        };

    } catch (error: any) {
        logger.error("Error in /submit handler: ", {error: error.message});
        return {
            status: 500,
            body: { error: "Internal Server Error" },
        };
    }
}