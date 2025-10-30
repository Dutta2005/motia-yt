
// global error handler
export const config = {
    name: "GlobalErrorHandler",
    type: "event",
    subscribes: ["yt.channel.error", "yt.videos.error", "yt.titles.error", "yt.email.error"],
    emits: ["yt.error.notified"],
};



export const handler = async (eventData: any, {emit, logger, state}: any) => {

    try {
        const data = eventData || {};
        const jobId = data.jobId;
        const email = data.email;
        const channelName = data.channelName;
        const error = data.error || "An unknown error occurred";
    
        logger.info("Handling global error notification", {jobId, email, error});
    
        const RESEND_API_KEY = process.env.RESEND_API_KEY;
        const RESEND_FROM_EMAIL = process.env.RESEND_FROM_EMAIL;
        if (!RESEND_API_KEY) {
            throw new Error("Missing RESEND_API_KEY");
        }
        if (!RESEND_FROM_EMAIL) {
            throw new Error("Missing RESEND_FROM_EMAIL");
        }
    
        const emailText = 
            `Dear User,\n
                We are facing some issues in generating better titles for your channel ${channelName}.\n
            `
        const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${RESEND_API_KEY}`,
            },
            body: JSON.stringify({
                from: RESEND_FROM_EMAIL,
                to: [email],
                subject: `Youtube Title Doctor - Error Notification for ${channelName}`,
                text: emailText,
            }),
        });
    
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`Failed to send email: ${response.status} - ${errorData.error?.message || 'Unknown email error'}`);
        }
    
        const emailResult = await response.json();
    
        await emit({
            topic: 'yt.error.notified',
            data: {
                jobId,
                email,
                emailId: emailResult.id,
            }
        });
    } catch (error: any) {
        logger.error("Failed to handle global error notification", {error});
    }
}