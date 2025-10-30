

//Step 3: fetch latest 5 videos from a youtube channel id using youtube data api

export const config = {
    name: "FetchVideos",
    type: "event",
    subscribes: ["yt.channel.resolved"],
    emits: ["yt.videos.fetched", "yt.videos.error"],
};

interface Video {
    videoId: string;
    title: string;
    url: string;
    publishedAt: string;
    thumbnail: string;
}

export const handler = async (eventData: any, {emit, logger, state}: any) => {

    let jobId: string | undefined;
    let email: string | undefined;

    try {
        const data = eventData || {};
        jobId = data.jobId;
        email = data.email;
        const channelId = data.channelId;
        const channelName = data.channelName;

        if (!channelId || !channelName) {
            throw new Error("Missing channelId or channelName in event data");
        }

        logger.info('Fetching videos for channel', {jobId, channelId});

        const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY;

        if (!YOUTUBE_API_KEY) {
            throw new Error("Missing YOUTUBE_API_KEY");
        }

        const jobData = await state.get(`job:${jobId}`);
        await state.set(`job:${jobId}`,  {
            ...jobData,
            status: 'fetching videos'
        })

        const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&channelId=${channelId}&order=date&type=video&maxResults=5&key=${YOUTUBE_API_KEY}`;

        const response = await fetch(searchUrl);
        const youtubeData = await response.json()

        if (!youtubeData.items || youtubeData.items.length === 0) {
            logger.warn("No videos found", {jobId, channelId});

            await state.set(`job: ${jobId}`, {
                ...jobData,
                status: 'failed',
                error: 'No videos found for this channel'
            })

            await emit({
                topic: "yt.videos.error",
                data: {
                    jobId,
                    email,
                    channelName,
                    error: "No videos found for this channel",
                }
            });
            return;
        }

        const videos: Video[] = youtubeData.items.map((item: any) => ({
            videoId: item.id.videoId,
            title: item.snippet.title,
            url: `https://www.youtube.com/watch?v=${item.id.videoId}`,
            publishedAt: item.snippet.publishedAt,
            thumbnail: item.snippet.thumbnails?.default?.url || '',
        }));

        logger.info('Fetched videos successfully', {jobId, videoCount: videos.length});

        await state.set(`job: ${jobId}`, {
            ...jobData,
            status: "videos fetched",
            videos,
        });

        await emit({
            topic: "yt.videos.fetched",
            data: {
                jobId,
                email,
                channelName,
                videos,
            }
        });

    } catch (error: any) {
        logger.error("Error in resolving channel: ", {error: error.message});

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
            topic: "yt.videos.error",
            data: {
                jobId,
                email,
                error: "Failed to fetch videos. Please try again.",
            }
        })
    }
}