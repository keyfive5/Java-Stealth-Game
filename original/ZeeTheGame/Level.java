import greenfoot.*;
public class Level extends World {
    public static int score = 0;
    GreenfootSound music= new GreenfootSound("bgmusic.mp3");
    public Level() {    
        super(1280, 800, 1, false);
    }
    
    public void increaseScore() {
        score = score + 1;
    }
    
    public void act(){
        showText("Score = " + score, 42,45);
    }
    
    public void started() {
     music.playLoop();
    }
    
    public void stopped() {
     music.pause();
    }
}
