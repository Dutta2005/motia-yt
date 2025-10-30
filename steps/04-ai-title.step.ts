
//Step 4: Uses OpenAI GPT-4 to generate improved titles
export const config = {
    name: "GenerateTitles",
    type: "event",
    subscribes: ["yt.videos.fetched"],
    emits: ["yt.titles.generated", "yt.titles.error"],
};

interface Video {
    videoId: string;
    title: string;
    url: string;
    publishedAt: string;
    thumbnail: string;
}
interface ImprovedTitle {
    original: string;
    improved: string;
    rationale: string;
    url: string;
}

export const handler = async (eventData: any, {emit, logger, state}: any) => {

    let jobId: string | undefined;
    let email: string | undefined;

    try {
        const data = eventData || {};
        jobId = data.jobId;
        email = data.email;
        // const channelId = data.channelId;
        const channelName = data.channelName;
        const videos: Video[] = data.videos;

        if (!videos || videos.length === 0) {
            throw new Error("No videos provided for title generation");
        }

        if (!channelName) {
            throw new Error("Missing channelName in event data");
        }

        logger.info('Fetching videos for channel', {jobId, videoCount: videos.length});

        const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

        if (!OPENAI_API_KEY) {
            throw new Error("Missing OPENAI_API_KEY");
        }

        const jobData = await state.get(`job:${jobId}`);
        await state.set(`job:${jobId}`,  {
            ...jobData,
            status: 'generating titles'
        })

        const videoTitles = videos.map((v: Video, idx: number) => `${idx + 1}. "${v.title}"`).join("\n");

        const prompt = `You are a Youtube title optimization expert. Below are ${videos.length} video titles from the channel "${channelName}".
        For each title, provide:
        1. An optimized and improved version that is more engaging and SEO-friendly and likely to get more clicks.
        2. A brief rationale (in 1-2 sentences) explaining why the new title is better.
        
        Guidelines:
        - Keep the core topic and authenticity
        - Use action verbs, numbers, and specific value propositions
        - Make it curiosity-inducing without being clickbait
        - Optimize for searchability and clarity
        
        Video Titles:
        ${videoTitles}
        
        Response in JSON format:
        {
            titles: [
                {
                    "original": "...",
                    "improved": "...",
                    "rationale": "...",
                    "url": "..."
                }
            ]
        }`;

        const response = await fetch("https://api.openai.com/v1/chat/completions", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${OPENAI_API_KEY}`
            },
            body: JSON.stringify({
                model: "gpt-4o-mini",
                messages: [
                    {
                        role: "system",
                        content: "You are an expert YouTube SEO and content strategist who helps creators to write better video titles."
                    },
                    {
                        role: "user",
                        content: prompt
                    }
                ],
                temperature: 0.7,
                response_format: {type: "json_object"}
            })
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`OpenAI API error: ${errorData.error?.message} || Unknown AI error`);
        }

        const aiResponse = await response.json();
        const aiContent = aiResponse.choices[0].message.content;
        const parsedResponse = typeof aiContent === 'string' ? JSON.parse(aiContent) : aiContent;

        if (!parsedResponse.titles || parsedResponse.titles.length !== videos.length) {
            throw new Error("AI response format is incorrect or does not match number of videos");
        }

        if (parsedResponse.titles.some((t: any) => !t.original || !t.improved || !t.rationale || !t.url)) {
            throw new Error("AI response is missing required fields in some titles");
        }

        const improvedTitles: ImprovedTitle[] = parsedResponse.titles.map((t: any, i: number) => ({
            original: t.original,
            improved: t.improved,
            rationale: t.rationale,
            url: videos[i].url
        }));

        logger.info("Successfully generated improved titles", {jobId, count: improvedTitles.length});

        await state.set(`job:${jobId}`, {
            ...jobData,
            status: 'titles ready',
            improvedTitles
        });

        await emit({
            topic: "yt.titles.generated",
            data: {
                jobId,
                improvedTitles,
                channelName,
                email,
            }
        });

    } catch (error: any) {
        logger.error("Error in generating titles for videos: ", {error: error.message});

        if (!jobId || !email) {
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
            topic: "yt.titles.error",
            data: {
                jobId,
                email,
                error: "Failed to fetch improved titles for videos. Please try again.",
            }
        })
    }
}