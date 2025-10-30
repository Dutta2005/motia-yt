
//Step 5: Sends formatted email with improved titles to the user
export const config = {
    name: "SendEmailWithTitles",
    type: "event",
    subscribes: ["yt.titles.generated"],
    emits: ["yt.email.sent", "yt.email.error"],
};

interface ImprovedTitle {
    original: string;
    improved: string;
    rationale: string;
    url: string;
}

export const handler = async (eventData: any, {emit, logger, state}: any) => {

    let jobId: string | undefined;
    // let email: string | undefined;

    try {
        const data = eventData || {};
        jobId = data.jobId;
        const email = data.email;
        const channelName = data.channelName;
        const improvedTitles = data.improvedTitles;

        if (!improvedTitles || improvedTitles.length === 0) {
            throw new Error("No improved titles provided for email");
        }

        logger.info('Preparing to send email', {jobId, email, titleCount: improvedTitles.length});

        const RESEND_API_KEY = process.env.RESEND_API_KEY;
        const RESEND_FROM_EMAIL = process.env.RESEND_FROM_EMAIL;
        if (!RESEND_API_KEY) {
            throw new Error("Missing RESEND_API_KEY");
        }
        if (!RESEND_FROM_EMAIL) {
            throw new Error("Missing RESEND_FROM_EMAIL");
        }

        const jobData = await state.get(`job:${jobId}`);
        await state.set(`job:${jobId}`,  {
            ...jobData,
            status: 'sending email'
        });

        const emailText = generateEmailText(channelName, improvedTitles);

        const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${RESEND_API_KEY}`,
            },
            body: JSON.stringify({
                from: RESEND_FROM_EMAIL,
                to: [email],
                subject: `Youtube Title Doctor - Improved Titles for ${channelName}`,
                text: emailText,
            }),
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`Failed to send email: ${response.status} - ${errorData.error?.message || 'Unknown email error'}`);
        }

        const emailResult = await response.json();

        logger.info("Email sent successfully", {jobId, email, emailId: emailResult.id});

        await state.set(`job:${jobId}`,  {
            ...jobData,
            status: 'email sent',
            emailId: emailResult.id,
            completedAt: new Date().toISOString(),
        })

        await emit({
            topic: "yt.email.sent",
            data: {
                jobId,
                email,
                emailId: emailResult.id,
            }
        });

    } catch (error: any) {
        logger.error("Error in sending emails: ", {error: error.message});

        if (!jobId || !eventData?.email) {
            logger.error("Cannot send error notification - missing jobId or email");
            return;
        }

        const jobData  = await state.get(`job: ${jobId}`);

        await state.set(`job: ${jobId}`, {
            ...jobData,
            status: 'failed',
            error: error.message
        })

        await emit({
            topic: "yt.email.error",
            data: {
                jobId,
                email: eventData.email,
                error: "Failed to send email. Please try again.",
            }
        })
    }
}

function generateEmailText(
    channelName: string,
    titles: ImprovedTitle[]
) : string {
    let text = `Youtube Title Doctor - Improved Titles for ${channelName}\n`;
    text += `${"=".repeat(50)}\n\n`;

    titles.forEach((t, idx) => {
        text += `Video ${idx + 1}:\n`;
        text += `---------------------\n`;
        text += `Original Title: "${t.original}"\n`;
        text += `Improved Title: "${t.improved}"\n`;
        text += `Why: ${t.rationale}\n`;
        text += `Watch: ${t.url}\n\n`;
    });

    text += `${"=".repeat(50)}\n\n`;
    text += "Thanks for using Youtube Title Doctor!\n";
    text += "Powered by Motia.dev!\n";

    return text;
}